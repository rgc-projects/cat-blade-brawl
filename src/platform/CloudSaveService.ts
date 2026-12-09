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
  cloudArchiveCount: number;
  cloudSummary: string;
  diagnosticNote: string;
  hasDirtyChanges: boolean;
  nextAutoSyncAtMs: number;
}

export interface TapCloudArchiveMeta {
  uuid?: string;
  archiveUuid?: string;
  archiveUUID?: string;
  archive_uuid?: string;
  archiveId?: string;
  archive_id?: string;
  id?: string;
  fileId?: string;
  archiveFileId?: string;
  file_id?: string;
  archive_file_id?: string;
  name?: string;
  archiveName?: string;
  archive_name?: string;
  summary?: string;
  modifiedTime?: number;
  modified_time?: number;
  updatedTime?: number;
  updated_time?: number;
  updateTime?: number;
  createdTime?: number;
  created_time?: number;
  saveTime?: number;
  save_time?: number;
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
  readFileSync?(filePath: string, encoding?: string): unknown;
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

function unwrapObjectCandidate(val: unknown): Record<string, unknown> | null {
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
    return null;
  }
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return null;
}

function extractArchiveUuid(item: unknown, depth = 0): string {
  if (depth > 3) return '';
  const obj = unwrapObjectCandidate(item);
  if (!obj) return '';
  const direct =
    obj.uuid ??
    obj.archiveUuid ??
    obj.archiveUUID ??
    obj.archive_uuid ??
    obj.archiveId ??
    obj.archive_id ??
    obj.id;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  if (typeof direct === 'number' && Number.isFinite(direct)) return String(direct);
  for (const nestedKey of ['archive', 'data', 'result', 'meta', 'archiveMetaData']) {
    if (nestedKey in obj) {
      const found = extractArchiveUuid(obj[nestedKey], depth + 1);
      if (found) return found;
    }
  }
  return '';
}

function extractArchiveFileId(item: unknown, depth = 0): string {
  if (depth > 3) return '';
  const obj = unwrapObjectCandidate(item);
  if (!obj) return '';
  const direct = obj.fileId ?? obj.archiveFileId ?? obj.file_id ?? obj.archive_file_id;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  if (typeof direct === 'number' && Number.isFinite(direct)) return String(direct);
  for (const nestedKey of ['archive', 'data', 'result', 'meta']) {
    if (nestedKey in obj) {
      const found = extractArchiveFileId(obj[nestedKey], depth + 1);
      if (found) return found;
    }
  }
  return '';
}

function extractArchiveName(item: TapCloudArchiveMeta): string {
  return String(item.name ?? item.archiveName ?? item.archive_name ?? '').trim();
}

function extractArchiveTimestamp(item: TapCloudArchiveMeta): number {
  return (
    Number(
      item.modifiedTime ??
        item.modified_time ??
        item.updatedTime ??
        item.updated_time ??
        item.updateTime ??
        item.createdTime ??
        item.created_time ??
        item.saveTime ??
        item.save_time ??
        0,
    ) || 0
  );
}

function normalizeArchiveList(res: unknown, depth = 0): TapCloudArchiveMeta[] {
  if (depth > 3 || res === null || res === undefined) return [];
  if (typeof res === 'string') {
    const trimmed = res.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        return normalizeArchiveList(JSON.parse(trimmed), depth + 1);
      } catch {
        return [];
      }
    }
    return [];
  }
  if (Array.isArray(res)) {
    return res.filter((x): x is TapCloudArchiveMeta => Boolean(x && typeof x === 'object'));
  }
  if (typeof res !== 'object') return [];
  const obj = res as Record<string, unknown>;
  const priorityKeys = [
    'archives',
    'saves',
    'list',
    'archiveList',
    'archive_list',
    'items',
    'records',
    'data',
    'result',
  ];
  for (const key of priorityKeys) {
    if (key in obj) {
      const found = normalizeArchiveList(obj[key], depth + 1);
      if (found.length > 0) return found;
    }
  }
  // 兜底遍历：兼容未来宿主自定义返回字段名中的对象数组
  for (const [key, val] of Object.entries(obj)) {
    if (priorityKeys.includes(key)) continue;
    if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
      return val.filter((x): x is TapCloudArchiveMeta => Boolean(x && typeof x === 'object'));
    }
  }
  return [];
}

function summarizeRawKeys(res: unknown): string {
  if (Array.isArray(res)) return `array(${res.length})`;
  if (res && typeof res === 'object') {
    const keys = Object.keys(res as Record<string, unknown>).slice(0, 6);
    return keys.length > 0 ? `keys:${keys.join(',')}` : 'empty-obj';
  }
  return typeof res;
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
          (res) => {
            // 若宿主桥接在接收 success 回调的同时返回一个 resolve(undefined) 的 Promise，绝不提前截断原生回调
            if (res !== undefined) finish(true, res);
          },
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
  private cloudArchiveCount = 0;
  private cloudSummary = '';
  private diagnosticNote = '';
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
      cloudArchiveCount: this.cloudArchiveCount,
      cloudSummary: this.cloudSummary,
      diagnosticNote: this.diagnosticNote,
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
    this.cloudArchiveCount = items.length;
    if (items.length === 0) {
      this.cloudSummary = '';
      this.diagnosticNote = `云端列表 0 条 (${summarizeRawKeys(res)})`;
      return null;
    }
    const matching = items.filter((item) => extractArchiveName(item) === CLOUD_ARCHIVE_NAME);
    const pool = matching.length > 0 ? matching : items;
    pool.sort((a, b) => extractArchiveTimestamp(b) - extractArchiveTimestamp(a));
    const chosen = pool[0];
    this.cloudSummary = String(chosen.summary ?? '').trim();
    const chosenUuid = extractArchiveUuid(chosen);
    this.diagnosticNote = `云端 ${items.length} 条${chosenUuid ? ` · ID:${chosenUuid.slice(0, 8)}` : ''}`;
    return chosen;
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
      archive_uuid: uuid,
      uuid,
      archiveId: uuid,
      archive_id: uuid,
      archiveFileId: fileId,
      archive_file_id: fileId,
      fileId,
      file_id: fileId,
      targetFilePath: targetPath,
      filePath: targetPath,
    });

    // 1. 优先识别直接内联返回的文本/二进制数据（兼容部分小游戏宿主不落盘直接回传 data）
    if (typeof res === 'string' || res instanceof ArrayBuffer || ArrayBuffer.isView(res)) {
      const direct = decodeBinaryOrText(res);
      if (direct.trim().startsWith('{')) return direct;
    }
    if (res && typeof res === 'object') {
      for (const dataKey of ['data', 'archiveData', 'content', 'buffer']) {
        if (res[dataKey] !== undefined && res[dataKey] !== null) {
          const inline = decodeBinaryOrText(res[dataKey]);
          if (inline.trim().startsWith('{')) return inline;
        }
      }
    }

    // 2. 从本地沙盒文件读取（兼容 filePath / tempFilePath / archiveFilePath / targetPath）
    const actualPath = String(
      res?.filePath ??
        res?.tempFilePath ??
        res?.archiveFilePath ??
        res?.archiveDataPath ??
        res?.path ??
        targetPath,
    );
    try {
      const readRes = await invokeTapAsync<Record<string, unknown>>(fs.readFile.bind(fs), {
        filePath: actualPath,
        encoding: 'utf8',
      });
      const text = decodeBinaryOrText(readRes?.data ?? readRes);
      if (text.trim()) return text;
    } catch (readErr) {
      if (typeof fs.readFileSync === 'function') {
        const syncText = decodeBinaryOrText(fs.readFileSync(actualPath, 'utf8'));
        if (syncText.trim()) return syncText;
      }
      throw readErr;
    }
    throw new Error('下载云存档文件为空');
  }

  /** 启动初始化：先拉取云端并与本地智能合并；绝不允许空设备直接覆盖老云档 */
  public async bootstrap(): Promise<{
    ok: boolean;
    localChanged: boolean;
    uploaded: boolean;
    foundCloudArchive: boolean;
    cloudArchiveCount: number;
    error?: string;
  }> {
    if (!this.isSupported()) {
      this.status = 'unsupported';
      this.emit();
      return {
        ok: false,
        localChanged: false,
        uploaded: false,
        foundCloudArchive: false,
        cloudArchiveCount: 0,
        error: '当前环境不支持 TapTap 云存档',
      };
    }
    if (this.inFlight) {
      return {
        ok: false,
        localChanged: false,
        uploaded: false,
        foundCloudArchive: false,
        cloudArchiveCount: this.cloudArchiveCount,
        error: '云存档正在同步中',
      };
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
          return {
            ok: true,
            localChanged,
            uploaded,
            foundCloudArchive: true,
            cloudArchiveCount: this.cloudArchiveCount,
          };
        }
        this.dirty = false;
        this.status = 'synced';
        this.emit();
        return {
          ok: true,
          localChanged,
          uploaded: false,
          foundCloudArchive: true,
          cloudArchiveCount: this.cloudArchiveCount,
        };
      }

      // 云端尚无存档：若本地非空则尝试作为种子上传（即使命中冷却也视为拉取完成并排队后台上传）
      this.bootstrapCompleted = true;
      if (!isFreshEmptyProgress(this.store.getSnapshot())) {
        this.dirty = true;
        this.inFlight = false;
        const up = await this.uploadNow(false);
        uploaded = up.ok;
        return {
          ok: up.ok || Boolean(up.rateLimited),
          localChanged: false,
          uploaded,
          foundCloudArchive: false,
          cloudArchiveCount: this.cloudArchiveCount,
          error: up.rateLimited ? undefined : up.error,
        };
      }

      this.status = 'idle';
      this.emit();
      return {
        ok: true,
        localChanged: false,
        uploaded: false,
        foundCloudArchive: false,
        cloudArchiveCount: 0,
      };
    } catch (err) {
      const msg = extractErrorText(err);
      this.lastError = msg;
      this.status = 'error';
      this.emit();
      return {
        ok: false,
        localChanged,
        uploaded,
        foundCloudArchive: this.cloudArchiveCount > 0,
        cloudArchiveCount: this.cloudArchiveCount,
        error: msg,
      };
    } finally {
      this.inFlight = false;
    }
  }

  /** 手动从云端拉取并安全合并到本地（不会丢失本地已解锁的英雄/皮肤/成就） */
  public async pullAndMergeNow(): Promise<{
    ok: boolean;
    localChanged: boolean;
    foundCloudArchive: boolean;
    cloudArchiveCount: number;
    error?: string;
  }> {
    const res = await this.bootstrap();
    return {
      ok: res.ok,
      localChanged: res.localChanged,
      foundCloudArchive: res.foundCloudArchive,
      cloudArchiveCount: res.cloudArchiveCount,
      error: res.error,
    };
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
      if (boot.uploaded) return { ok: true };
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

      // 2. 若本地尚未缓存云端 UUID，先尝试快速核对一次云端列表避免重复建槽
      if (!this.cloudArchiveUuid) {
        try {
          const existing = await this.listMainArchive();
          if (existing) {
            this.cloudArchiveUuid = extractArchiveUuid(existing) || null;
          }
        } catch {
          // 列表查询偶发失败时直接走创建兜底
        }
      }

      // 3. 同时传嵌套 archiveMetaData 与平铺字段（兼容不同版本 TapTap 小游戏桥接）
      const archiveMetaData = {
        name: CLOUD_ARCHIVE_NAME,
        summary,
        playtime: playtimeSec,
        extra,
      };
      const commonUploadOpts = {
        archiveMetaData,
        name: CLOUD_ARCHIVE_NAME,
        summary,
        description: summary,
        playtime: playtimeSec,
        extra,
        archiveFilePath: uploadPath,
        fileDataPath: uploadPath,
        filePath: uploadPath,
      };

      if (this.cloudArchiveUuid) {
        const res = await invokeTapAsync<TapCloudArchiveMeta>(cloud.updateArchive.bind(cloud), {
          ...commonUploadOpts,
          archiveUUID: this.cloudArchiveUuid,
          archiveUuid: this.cloudArchiveUuid,
          archive_uuid: this.cloudArchiveUuid,
          uuid: this.cloudArchiveUuid,
          archiveId: this.cloudArchiveUuid,
          archive_id: this.cloudArchiveUuid,
        });
        const nextUuid = extractArchiveUuid(res);
        if (nextUuid) this.cloudArchiveUuid = nextUuid;
        this.cloudArchiveCount = Math.max(1, this.cloudArchiveCount);
        this.cloudSummary = summary;
        this.diagnosticNote = `已更新云档${this.cloudArchiveUuid ? ` · ID:${this.cloudArchiveUuid.slice(0, 8)}` : ''}`;
      } else {
        const res = await invokeTapAsync<TapCloudArchiveMeta>(
          cloud.createArchive.bind(cloud),
          commonUploadOpts,
        );
        const createdUuid = extractArchiveUuid(res);
        this.cloudArchiveUuid = createdUuid || this.cloudArchiveUuid;
        this.cloudArchiveCount = Math.max(1, this.cloudArchiveCount);
        this.cloudSummary = summary;
        this.diagnosticNote = `已创建云档${this.cloudArchiveUuid ? ` · ID:${this.cloudArchiveUuid.slice(0, 8)}` : ` (${summarizeRawKeys(res)})`}`;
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
