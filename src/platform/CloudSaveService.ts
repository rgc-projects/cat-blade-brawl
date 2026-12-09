/**
 * TapTap 小游戏官方云存档跨端同步服务（Android / iOS / iPadOS / Windows PC 同账号自动互通）
 *
 * 严格遵循 TapTap 小游戏双层云存档规范：
 * 1. 先通过 tap.getFileSystemManager() 读写本地沙盒文件（tapfile://usr/...）；
 * 2. 再通过 tap.getCloudSaveManager() 执行 getArchiveList / getArchiveData / createArchive / updateArchive；
 * 3. 单飞互斥锁（禁止并发更新同一槽位）+ 65s 自动上传冷却节流（严格遵守官方 1 次/分钟限流）+ 400001 自动退避重试；
 * 4. 启动零覆盖铁律：新设备/空档在完成首次云端拉取合并前绝不自动上传，杜绝“新机空档覆盖老号”；
 * 5. 浏览器/非 TapTap 宿主环境零报错静默降级为本地模式，无缝保留原有存档码导入/导出能力。
 */

import { isFreshEmptyProgress, ProgressStore } from './ProgressStore';

export const CLOUD_ARCHIVE_NAME = 'cat_blade_main_v1';
const CLOUD_LOCAL_UPLOAD_FILE = 'cat_blade_cloud_upload.json';
const CLOUD_LOCAL_DOWNLOAD_FILE = 'cat_blade_cloud_download.json';
const DEFAULT_AUTO_UPLOAD_COOLDOWN_MS = 65_000;
const DEFAULT_MANUAL_UPLOAD_COOLDOWN_MS = 10_000;
const API_TIMEOUT_MS = 12_000;

export type CloudSyncStatus = 'unsupported' | 'idle' | 'syncing' | 'synced' | 'pending' | 'error';

export interface CloudSaveStatusSnapshot {
  supported: boolean;
  status: CloudSyncStatus;
  lastSyncedAtMs: number;
  lastError: string;
  cloudArchiveUuid: string | null;
  hasDirtyChanges: boolean;
  nextAutoSyncAtMs: number;
}

export interface TapCloudArchiveMeta {
  uuid?: string;
  archiveUuid?: string;
  archiveUUID?: string;
  archiveId?: string;
  id?: string;
  fileId?: string;
  archiveFileId?: string;
  file_id?: string;
  name?: string;
  archiveName?: string;
  summary?: string;
  modifiedTime?: number;
  updatedTime?: number;
  createdTime?: number;
}

export interface TapCloudSaveManagerLike {
  getArchiveList?(opts: Record<string, unknown>): unknown;
  createArchive?(opts: Record<string, unknown>): unknown;
  updateArchive?(opts: Record<string, unknown>): unknown;
  getArchiveData?(opts: Record<string, unknown>): unknown;
}

export interface TapFileSystemManagerLike {
  writeFile?(opts: Record<string, unknown>): unknown;
  readFile?(opts: Record<string, unknown>): unknown;
}

export interface TapCloudRuntimeLike {
  env?: { USER_DATA_PATH?: string };
  getCloudSaveManager?(): TapCloudSaveManagerLike | null | undefined;
  getFileSystemManager?(): TapFileSystemManagerLike | null | undefined;
  login?(opts: Record<string, unknown>): unknown;
  onHide?(cb: () => void): void;
}

export interface CloudSaveServiceOptions {
  runtimeProvider?: () => TapCloudRuntimeLike | null;
  nowProvider?: () => number;
  autoUploadCooldownMs?: number;
  manualUploadCooldownMs?: number;
  onRemoteApplied?: () => void;
}

function defaultRuntimeProvider(): TapCloudRuntimeLike | null {
  const g = globalThis as unknown as { tap?: TapCloudRuntimeLike };
  return g.tap ?? null;
}

function extractArchiveUuid(item: TapCloudArchiveMeta): string {
  return String(item.uuid ?? item.archiveUuid ?? item.archiveUUID ?? item.archiveId ?? item.id ?? '').trim();
}

function extractArchiveFileId(item: TapCloudArchiveMeta): string {
  return String(item.fileId ?? item.archiveFileId ?? item.file_id ?? '').trim();
}

function extractArchiveName(item: TapCloudArchiveMeta): string {
  return String(item.name ?? item.archiveName ?? '').trim();
}

function extractArchiveTimestamp(item: TapCloudArchiveMeta): number {
  return Number(item.modifiedTime ?? item.updatedTime ?? item.createdTime ?? 0) || 0;
}

function normalizeArchiveList(res: unknown): TapCloudArchiveMeta[] {
  if (Array.isArray(res)) return res as TapCloudArchiveMeta[];
  if (!res || typeof res !== 'object') return [];
  const obj = res as Record<string, unknown>;
  const candidates = [obj.archives, obj.list, obj.data, obj.archiveList];
  for (const c of candidates) {
    if (Array.isArray(c)) return c as TapCloudArchiveMeta[];
    if (c && typeof c === 'object') {
      const nested = (c as Record<string, unknown>).archives ?? (c as Record<string, unknown>).list;
      if (Array.isArray(nested)) return nested as TapCloudArchiveMeta[];
    }
  }
  return [];
}

function extractErrorText(err: unknown): string {
  if (!err) return '未知云存档错误';
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message || '云存档调用失败';
  if (typeof err === 'object') {
    const o = err as Record<string, unknown>;
    const code = o.code ?? o.errCode ?? o.errorCode;
    const msg = o.errMsg ?? o.message ?? o.msg ?? o.error;
    if (code !== undefined && msg) return `[${code}] ${msg}`;
    if (msg) return String(msg);
    if (code !== undefined) return `错误码 ${code}`;
  }
  return '云存档同步失败';
}

function isRateLimitError(errText: string): boolean {
  const lower = errText.toLowerCase();
  return (
    lower.includes('400001') ||
    lower.includes('rate') ||
    lower.includes('frequent') ||
    lower.includes('limit') ||
    lower.includes('频繁') ||
    lower.includes('限流')
  );
}

function isAuthError(errText: string): boolean {
  const lower = errText.toLowerCase();
  return (
    lower.includes('login') ||
    lower.includes('auth') ||
    lower.includes('token') ||
    lower.includes('401') ||
    lower.includes('未登录') ||
    lower.includes('授权')
  );
}

function decodeBinaryOrText(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data instanceof ArrayBuffer) {
    return new TextDecoder('utf-8').decode(new Uint8Array(data));
  }
  if (ArrayBuffer.isView(data)) {
    return new TextDecoder('utf-8').decode(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
  }
  if (data && typeof data === 'object') {
    return JSON.stringify(data);
  }
  return '';
}

function invokeTapAsync<T = Record<string, unknown>>(
  fn: ((opts: Record<string, unknown>) => unknown) | undefined,
  opts: Record<string, unknown>,
  timeoutMs = API_TIMEOUT_MS,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (typeof fn !== 'function') {
      reject(new Error('TapTap 云存档接口不可用'));
      return;
    }
    let settled = false;
    const timer =
      timeoutMs > 0
        ? globalThis.setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(new Error('云存档请求超时'));
          }, timeoutMs)
        : null;

    const finish = (ok: boolean, val: unknown) => {
      if (settled) return;
      settled = true;
      if (timer !== null) globalThis.clearTimeout(timer);
      if (ok) resolve(val as T);
      else reject(val);
    };

    try {
      const ret = fn({
        ...opts,
        success: (res: unknown) => finish(true, res),
        fail: (err: unknown, extraMsg?: unknown) => {
          if (extraMsg !== undefined && (typeof err === 'number' || typeof err === 'string')) {
            finish(false, `[${err}] ${extraMsg}`);
          } else {
            finish(false, err);
          }
        },
      });
      if (ret && typeof (ret as PromiseLike<unknown>).then === 'function') {
        (ret as PromiseLike<unknown>).then(
          (res) => finish(true, res),
          (err) => finish(false, err),
        );
      }
    } catch (err) {
      finish(false, err);
    }
  });
}

export class CloudSaveService {
  private readonly store: ProgressStore;
  private readonly runtimeProvider: () => TapCloudRuntimeLike | null;
  private readonly nowProvider: () => number;
  private readonly autoUploadCooldownMs: number;
  private readonly manualUploadCooldownMs: number;
  private readonly onRemoteApplied?: () => void;

  private status: CloudSyncStatus = 'idle';
  private lastSyncedAtMs = 0;
  private lastUploadAttemptAtMs = 0;
  private lastError = '';
  private cloudArchiveUuid: string | null = null;
  private bootstrapCompleted = false;
  private inFlight = false;
  private dirty = false;
  private scheduledTimer: ReturnType<typeof setTimeout> | null = null;
  private nextAutoSyncAtMs = 0;
  private loginRetried = false;
  private readonly listeners = new Set<(snap: CloudSaveStatusSnapshot) => void>();
  private unsubscribeStore: (() => void) | null = null;

  constructor(store: ProgressStore, options: CloudSaveServiceOptions = {}) {
    this.store = store;
    this.runtimeProvider = options.runtimeProvider ?? defaultRuntimeProvider;
    this.nowProvider = options.nowProvider ?? (() => Date.now());
    this.autoUploadCooldownMs = options.autoUploadCooldownMs ?? DEFAULT_AUTO_UPLOAD_COOLDOWN_MS;
    this.manualUploadCooldownMs = options.manualUploadCooldownMs ?? DEFAULT_MANUAL_UPLOAD_COOLDOWN_MS;
    this.onRemoteApplied = options.onRemoteApplied;

    if (!this.isSupported()) {
      this.status = 'unsupported';
    }
  }

  public isSupported(): boolean {
    const rt = this.runtimeProvider();
    if (!rt) return false;
    try {
      const cloud = rt.getCloudSaveManager?.();
      const fs = rt.getFileSystemManager?.();
      return Boolean(
        cloud &&
          fs &&
          typeof cloud.getArchiveList === 'function' &&
          typeof cloud.createArchive === 'function' &&
          typeof cloud.updateArchive === 'function' &&
          typeof cloud.getArchiveData === 'function' &&
          typeof fs.writeFile === 'function' &&
          typeof fs.readFile === 'function',
      );
    } catch {
      return false;
    }
  }

  public getStatusSnapshot(): CloudSaveStatusSnapshot {
    const supported = this.isSupported();
    return {
      supported,
      status: supported ? this.status : 'unsupported',
      lastSyncedAtMs: this.lastSyncedAtMs,
      lastError: this.lastError,
      cloudArchiveUuid: this.cloudArchiveUuid,
      hasDirtyChanges: this.dirty,
      nextAutoSyncAtMs: this.nextAutoSyncAtMs,
    };
  }

  public subscribe(listener: (snap: CloudSaveStatusSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getStatusSnapshot();
    for (const fn of this.listeners) {
      try {
        fn(snap);
      } catch {
        // 忽略 UI 监听错误
      }
    }
  }

  /** 启动时自动绑定本地存档变更监听、切后台冲刷钩子，并执行首次拉取合并 */
  public startAutoSync(): void {
    if (!this.isSupported()) {
      this.status = 'unsupported';
      this.emit();
      return;
    }

    if (!this.unsubscribeStore) {
      this.unsubscribeStore = this.store.subscribeSave(() => {
        this.markDirtyAndScheduleUpload();
      });
    }

    const rt = this.runtimeProvider();
    try {
      rt?.onHide?.(() => {
        this.flushIfReady();
      });
    } catch {
      // 忽略宿主不支持 onHide 的情况
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.flushIfReady();
        }
      });
    }

    void this.bootstrap();
  }

  public destroy(): void {
    if (this.scheduledTimer !== null) {
      globalThis.clearTimeout(this.scheduledTimer);
      this.scheduledTimer = null;
    }
    this.unsubscribeStore?.();
    this.unsubscribeStore = null;
    this.listeners.clear();
  }

  private getBaseDir(): string {
    const rt = this.runtimeProvider();
    const raw = rt?.env?.USER_DATA_PATH ?? 'tapfile://usr';
    return raw.replace(/\/+$/, '');
  }

  private async tryLoginOnce(): Promise<boolean> {
    if (this.loginRetried) return false;
    this.loginRetried = true;
    const rt = this.runtimeProvider();
    if (!rt || typeof rt.login !== 'function') return false;
    try {
      await invokeTapAsync(rt.login.bind(rt), {});
      return true;
    } catch {
      return false;
    }
  }

  private async listMainArchive(): Promise<TapCloudArchiveMeta | null> {
    const rt = this.runtimeProvider();
    const cloud = rt?.getCloudSaveManager?.();
    if (!cloud?.getArchiveList) return null;

    let res: unknown;
    try {
      res = await invokeTapAsync(cloud.getArchiveList.bind(cloud), {});
    } catch (err) {
      if (isAuthError(extractErrorText(err)) && (await this.tryLoginOnce())) {
        res = await invokeTapAsync(cloud.getArchiveList.bind(cloud), {});
      } else {
        throw err;
      }
    }

    const items = normalizeArchiveList(res);
    const matching = items.filter((item) => extractArchiveName(item) === CLOUD_ARCHIVE_NAME);
    const pool = matching.length > 0 ? matching : items;
    if (pool.length === 0) return null;
    pool.sort((a, b) => extractArchiveTimestamp(b) - extractArchiveTimestamp(a));
    return pool[0];
  }

  private async downloadArchiveRaw(meta: TapCloudArchiveMeta): Promise<string> {
    const rt = this.runtimeProvider();
    const cloud = rt?.getCloudSaveManager?.();
    const fs = rt?.getFileSystemManager?.();
    if (!cloud?.getArchiveData || !fs?.readFile) {
      throw new Error('云存档读取能力不可用');
    }

    const uuid = extractArchiveUuid(meta);
    const fileId = extractArchiveFileId(meta);
    const targetPath = `${this.getBaseDir()}/${CLOUD_LOCAL_DOWNLOAD_FILE}`;

    const res = await invokeTapAsync<Record<string, unknown>>(cloud.getArchiveData.bind(cloud), {
      archiveUUID: uuid,
      archiveUuid: uuid,
      uuid,
      archiveId: uuid,
      archiveFileId: fileId,
      fileId,
      targetFilePath: targetPath,
      filePath: targetPath,
    });

    if (res && typeof res === 'object' && res.data !== undefined && res.data !== null) {
      const inline = decodeBinaryOrText(res.data);
      if (inline.trim().startsWith('{')) return inline;
    }

    const actualPath = String(res?.filePath ?? res?.tempFilePath ?? targetPath);
    const readRes = await invokeTapAsync<Record<string, unknown>>(fs.readFile.bind(fs), {
      filePath: actualPath,
      encoding: 'utf8',
    });
    return decodeBinaryOrText(readRes?.data ?? readRes);
  }

  /** 启动初始化：先拉取云端并与本地智能合并；绝不允许空设备直接覆盖老云档 */
  public async bootstrap(): Promise<{ ok: boolean; localChanged: boolean; uploaded: boolean; error?: string }> {
    if (!this.isSupported()) {
      this.status = 'unsupported';
      this.emit();
      return { ok: false, localChanged: false, uploaded: false, error: '当前环境不支持 TapTap 云存档' };
    }
    if (this.inFlight) {
      return { ok: false, localChanged: false, uploaded: false, error: '云存档正在同步中' };
    }

    this.inFlight = true;
    this.status = 'syncing';
    this.lastError = '';
    this.emit();

    let localChanged = false;
    let uploaded = false;
    try {
      const archive = await this.listMainArchive();
      if (archive) {
        this.cloudArchiveUuid = extractArchiveUuid(archive) || null;
        const raw = await this.downloadArchiveRaw(archive);
        const mergeRes = this.store.importAndMergeCloudPayload(raw);
        if (!mergeRes.ok) {
          throw new Error(mergeRes.error ?? '云存档合并失败');
        }
        localChanged = mergeRes.localChanged;
        if (localChanged) {
          this.onRemoteApplied?.();
        }
        this.bootstrapCompleted = true;
        this.lastSyncedAtMs = this.nowProvider();
        if (mergeRes.cloudNeedsUpdate) {
          this.dirty = true;
          this.inFlight = false;
          const up = await this.uploadNow(false);
          uploaded = up.ok;
          return { ok: true, localChanged, uploaded };
        }
        this.dirty = false;
        this.status = 'synced';
        this.emit();
        return { ok: true, localChanged, uploaded: false };
      }

      // 云端尚无存档：若本地非空则直接作为种子上传，若为空档则等待玩家产生进度再上传
      this.bootstrapCompleted = true;
      if (!isFreshEmptyProgress(this.store.getSnapshot())) {
        this.dirty = true;
        this.inFlight = false;
        const up = await this.uploadNow(false);
        uploaded = up.ok;
        return { ok: up.ok, localChanged: false, uploaded, error: up.error };
      }

      this.status = 'synced';
      this.lastSyncedAtMs = this.nowProvider();
      this.emit();
      return { ok: true, localChanged: false, uploaded: false };
    } catch (err) {
      const msg = extractErrorText(err);
      this.lastError = msg;
      this.status = 'error';
      this.emit();
      return { ok: false, localChanged, uploaded, error: msg };
    } finally {
      this.inFlight = false;
    }
  }

  /** 手动从云端拉取并安全合并到本地（不会丢失本地已解锁的英雄/皮肤/成就） */
  public async pullAndMergeNow(): Promise<{ ok: boolean; localChanged: boolean; error?: string }> {
    const res = await this.bootstrap();
    return { ok: res.ok, localChanged: res.localChanged, error: res.error };
  }

  /** 标记本地发生有效进度变动，并按 65s 冷却安全调度后台上传 */
  public markDirtyAndScheduleUpload(): void {
    if (!this.isSupported()) return;
    if (isFreshEmptyProgress(this.store.getSnapshot())) return;
    this.dirty = true;

    if (!this.bootstrapCompleted) {
      this.status = 'pending';
      this.emit();
      return;
    }

    const now = this.nowProvider();
    const elapsed = now - this.lastUploadAttemptAtMs;
    const waitMs = Math.max(0, this.autoUploadCooldownMs - elapsed);

    if (this.inFlight || waitMs > 0) {
      this.status = 'pending';
      this.nextAutoSyncAtMs = now + Math.max(waitMs, 1500);
      this.scheduleTimer(Math.max(waitMs, 1500));
      this.emit();
      return;
    }

    void this.uploadNow(false);
  }

  /** 切后台时若冷却已到且有未同步数据，立即发起一次静默上传 */
  public flushIfReady(): void {
    if (!this.isSupported() || !this.bootstrapCompleted || !this.dirty || this.inFlight) return;
    const elapsed = this.nowProvider() - this.lastUploadAttemptAtMs;
    if (elapsed >= this.autoUploadCooldownMs) {
      void this.uploadNow(false);
    }
  }

  private scheduleTimer(delayMs: number): void {
    if (this.scheduledTimer !== null) {
      globalThis.clearTimeout(this.scheduledTimer);
    }
    this.scheduledTimer = globalThis.setTimeout(() => {
      this.scheduledTimer = null;
      this.nextAutoSyncAtMs = 0;
      if (this.dirty && !this.inFlight && this.bootstrapCompleted) {
        void this.uploadNow(false);
      }
    }, delayMs);
  }

  /** 执行单飞安全上传（manual=true 用于设置页手动点击，带 10s 防连点保护） */
  public async uploadNow(manual = true): Promise<{ ok: boolean; error?: string; rateLimited?: boolean }> {
    if (!this.isSupported()) {
      return { ok: false, error: '当前环境不支持 TapTap 云存档' };
    }
    if (this.inFlight) {
      return { ok: false, error: '正在同步中，请稍候' };
    }

    // 首次启动尚未完成云端合并时，手动点击先执行安全拉取合并，避免空档覆盖云端
    if (!this.bootstrapCompleted) {
      const boot = await this.bootstrap();
      if (!boot.ok) return { ok: false, error: boot.error };
      if (!this.dirty && !manual) return { ok: true };
    }

    const now = this.nowProvider();
    const minGap = manual ? this.manualUploadCooldownMs : this.autoUploadCooldownMs;
    const elapsed = now - this.lastUploadAttemptAtMs;
    if (this.lastUploadAttemptAtMs > 0 && elapsed < minGap) {
      const remainSec = Math.ceil((minGap - elapsed) / 1000);
      this.dirty = true;
      this.status = 'pending';
      this.nextAutoSyncAtMs = now + (this.autoUploadCooldownMs - elapsed);
      this.scheduleTimer(Math.max(1500, this.autoUploadCooldownMs - elapsed));
      this.emit();
      return { ok: false, rateLimited: true, error: `同步冷却中，请 ${remainSec} 秒后再试` };
    }

    const rt = this.runtimeProvider();
    const cloud = rt?.getCloudSaveManager?.();
    const fs = rt?.getFileSystemManager?.();
    if (!cloud?.createArchive || !cloud?.updateArchive || !fs?.writeFile) {
      return { ok: false, error: 'TapTap 云存档接口不可用' };
    }

    this.inFlight = true;
    this.lastUploadAttemptAtMs = now;
    this.status = 'syncing';
    this.lastError = '';
    this.emit();

    try {
      const payload = this.store.exportCloudPayload();
      const { summary, playtimeSec, extra } = this.store.buildCloudSummary();
      const uploadPath = `${this.getBaseDir()}/${CLOUD_LOCAL_UPLOAD_FILE}`;

      // 1. 先落盘到本地 tapfile://usr 目录
      await invokeTapAsync(fs.writeFile.bind(fs), {
        filePath: uploadPath,
        data: payload,
        encoding: 'utf8',
      });

      // 2. 若云端已有 UUID 则更新，否则创建新槽位（ASCII 名称无中文无空格）
      const archiveMetaData = {
        name: CLOUD_ARCHIVE_NAME,
        summary,
        playtime: playtimeSec,
        extra,
      };

      if (this.cloudArchiveUuid) {
        const res = await invokeTapAsync<TapCloudArchiveMeta>(cloud.updateArchive.bind(cloud), {
          archiveUUID: this.cloudArchiveUuid,
          archiveUuid: this.cloudArchiveUuid,
          uuid: this.cloudArchiveUuid,
          archiveId: this.cloudArchiveUuid,
          archiveMetaData,
          archiveFilePath: uploadPath,
          fileDataPath: uploadPath,
          filePath: uploadPath,
        });
        const nextUuid = extractArchiveUuid(res ?? {});
        if (nextUuid) this.cloudArchiveUuid = nextUuid;
      } else {
        const res = await invokeTapAsync<TapCloudArchiveMeta>(cloud.createArchive.bind(cloud), {
          archiveMetaData,
          archiveFilePath: uploadPath,
          fileDataPath: uploadPath,
          filePath: uploadPath,
        });
        this.cloudArchiveUuid = extractArchiveUuid(res ?? {}) || this.cloudArchiveUuid;
      }

      this.dirty = false;
      this.nextAutoSyncAtMs = 0;
      this.lastSyncedAtMs = this.nowProvider();
      this.status = 'synced';
      this.lastError = '';
      this.emit();
      return { ok: true };
    } catch (err) {
      const msg = extractErrorText(err);
      this.dirty = true;
      if (isRateLimitError(msg)) {
        // 命中 TapTap 官方 1 分钟限流：自动静默排队 65s 后重试，不打扰玩家
        this.status = 'pending';
        this.lastError = '同步频率受限，稍后自动重试';
        this.nextAutoSyncAtMs = this.nowProvider() + this.autoUploadCooldownMs;
        this.scheduleTimer(this.autoUploadCooldownMs);
        this.emit();
        return { ok: false, rateLimited: true, error: this.lastError };
      }
      this.lastError = msg;
      this.status = 'error';
      this.emit();
      return { ok: false, error: msg };
    } finally {
      this.inFlight = false;
    }
  }
}
