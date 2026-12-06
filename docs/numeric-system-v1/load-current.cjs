'use strict';
const fs=require('fs'),path=require('path'),Module=require('module'),ts=require(path.resolve(__dirname,'../../node_modules/typescript'));
const source=path.join(__dirname,'snapshot/src');
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,f);
const resolve=Module._resolveFilename;Module._resolveFilename=function(id,parent,...args){return resolve.call(this,id.startsWith('@core/')?path.join(source,'core',id.slice(6)+'.ts'):id,parent,...args);};
module.exports={...require(path.join(source,'core/catalog.ts')),...require(path.join(source,'core/chapters.ts')),...require(path.join(source,'core/heroes.ts')),...require(path.join(source,'core/meta.ts')),...require(path.join(source,'core/GameEngine.ts')),...require(path.join(source,'platform/ProgressStore.ts'))};
