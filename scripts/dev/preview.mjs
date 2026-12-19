/** Codex와 Claude가 함께 쓰는 운영 콘텐츠 기반 개발 서버. 운영 배포는 하지 않는다. */
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { userInfo } from 'node:os';
import { createHash } from 'node:crypto';
import { localPreviewDatabaseUrl } from '../../lib/db/preview-database.ts';

const root = resolve(import.meta.dirname, '../..');
process.chdir(root);
const args = process.argv.slice(2);
const command = args[0] && !args[0].startsWith('--') ? args.shift() : 'start';
function option(name, fallback) { const i=args.indexOf(name); return i<0?fallback:args[i+1]; }
const operator = option('--operator', process.env.KO_PREVIEW_OPERATOR ?? 'codex');
if (!/^[a-z][a-z0-9_]{0,20}$/.test(operator)) throw Error('작업자 이름은 영문 소문자·숫자·밑줄로 입력해 주세요.');
const port = Number(option('--port', operator==='claude'?'5202':'5201'));
if (!Number.isInteger(port) || port<1024 || port>65535) throw Error('개발 서버 포트를 확인해 주세요.');
const local = resolve('.local/dev-preview', operator);
const req=createRequire(resolve('lib/db/package.json'));
const {Pool}=req('pg');
const git=(...a)=>execFileSync('git',a,{encoding:'utf8'}).trim();
function sourceIdentity() {
  const diff=git('diff','HEAD','--binary');
  const untracked=git('ls-files','--others','--exclude-standard','--','scripts/dev','lib/db').split('\n').filter(p=>/\.(?:mjs|ts)$/.test(p));
  const hash=createHash('sha256').update(diff);
  for(const file of untracked)
    hash.update(file).update(readFileSync(file));
  return { revision:git('rev-parse','HEAD'), changes:hash.digest('hex'), dirty:!!diff||!!untracked.length };
}
async function run(file, argv, env) {
  await new Promise((ok,fail)=>{
    const child=spawn(file,argv,{cwd:root,env,stdio:'inherit'});
    child.once('error',fail);child.once('exit',code=>code===0?ok():fail(Error(`개발 환경 명령 실패 (${file}, 종료 ${code})`)));
  });
}
async function renderEnv(service) {
  const response=await fetch(`https://api.render.com/v1/services/${service}/env-vars?limit=100`,{
    headers:{authorization:`Bearer ${process.env.RENDER_API_KEY}`},signal:AbortSignal.timeout(30_000),
  });
  if(!response.ok)throw Error(`개발 환경 설정 읽기 실패 (${response.status})`);
  return Object.fromEntries((await response.json()).map(x=>{const v=x.envVar??x;return [v.key,v.value];}));
}
async function runtimeEnv() {
  const env={...process.env};
  // 비밀값은 현재 실행의 메모리로만 전달하며 파일·명령 인수·로그에는 쓰지 않는다.
  if(!env.KO_PREVIEW_MIRROR_FILE && !env.KO_PREVIEW_MIRROR_TOKEN && env.RENDER_API_KEY) {
    const production=await renderEnv('srv-daml9kqd0e5s73fsnjs0');
    env.KO_PREVIEW_MIRROR_TOKEN=production.DEV_CATALOG_READ_TOKEN;
  }
  if((!env.ADMIN_EMAIL||!env.ADMIN_PASSWORD||!env.ADMIN_USERNAME) && env.RENDER_API_KEY) {
    const preview=await renderEnv('srv-dbgc9lgu01pc73anufm0');
    for(const key of ['ADMIN_EMAIL','ADMIN_PASSWORD','ADMIN_USERNAME'])env[key]??=preview[key];
  }
  if(!env.KO_PREVIEW_MIRROR_FILE && !env.KO_PREVIEW_MIRROR_TOKEN)throw Error('KO_PREVIEW_MIRROR_TOKEN 또는 읽기 권한이 있는 RENDER_API_KEY가 필요합니다.');
  if(!env.ADMIN_EMAIL||!env.ADMIN_PASSWORD||!env.ADMIN_USERNAME)throw Error('별도 테스트 관리자 설정(ADMIN_EMAIL·ADMIN_PASSWORD·ADMIN_USERNAME)이 필요합니다.');
  env.KO_PREVIEW_MIRROR_URL??='https://ko-card-game-vr69.onrender.com/api/dev/mirror';
  env.KO_PREVIEW_DATABASE_URL=localPreviewDatabaseUrl(env.KO_PREVIEW_DATABASE_URL??`postgresql://${encodeURIComponent(userInfo().username)}@127.0.0.1:5432/ko_preview_${operator}`);
  env.KO_ISOLATED_SPRITE_PREVIEW='1';env.KO_PREVIEW_REQUIRE_MIRROR='1';
  env.KO_PREVIEW_UNLOCK_HIDDEN??='1';env.KO_PREVIEW_DATABASE_KIND='postgresql';
  env.PORT=String(port);env.PREVIEW_ORIGIN=`http://127.0.0.1:${port}`;env.PREVIEW_DATA_DIR=resolve(local,'data');
  env.NODE_ENV='production';env.ENABLE_TEST_AUTH='false';env.BASE_PATH='/';
  env.NO_PROXY=[env.NO_PROXY??env.no_proxy??'', '127.0.0.1', 'localhost', '::1'].filter(Boolean).join(',');
  env.no_proxy=env.NO_PROXY;
  env.VITE_BUILD_REVISION=sourceIdentity().revision;
  env.KO_PREVIEW_SOURCE_CHANGED=sourceIdentity().dirty?'1':'0';
  for(const key of ['DATABASE_URL','SUPABASE_URL','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','SUPABASE_STORAGE_BUCKET','RENDER_EXTERNAL_URL','RENDER_GIT_COMMIT','RENDER_API_KEY','GH_TOKEN'])delete env[key];
  return env;
}
async function build() {
  const env={...process.env,KO_PREVIEW_DATABASE_KIND:'postgresql',NODE_ENV:'production',BASE_PATH:'/',VITE_BUILD_REVISION:sourceIdentity().revision};
  delete env.RENDER_GIT_COMMIT;
  await run('pnpm',['exec','tsc','--build'],env);
  await run('pnpm',['--filter','@workspace/ko-game','build'],env);
  await run(process.execPath,['--import','./docs/qa/checkpoints/20261006/qa-loader.mjs','scripts/sprite-preview/build.mjs'],env);
  await mkdir(local,{recursive:true});
  await writeFile(resolve(local,'build.json'),JSON.stringify({...sourceIdentity(),nodeVersion:process.versions.node,builtAt:new Date().toISOString()}));
}
async function main() {
  const required=(await readFile('.node-version','utf8')).trim();
  if(process.versions.node!==required)throw Error(`운영과 같은 Node ${required}로 실행해 주세요. 현재 ${process.versions.node}입니다.`);
  if(command==='build'){await build();return;}
  if(command==='check') {
    const response=await fetch(`http://127.0.0.1:${port}/api/healthz`,{signal:AbortSignal.timeout(10_000)});
    if(!response.ok)throw Error('개발 서버가 응답하지 않습니다.');
    const health=await response.json();
    if(health.revision!==sourceIdentity().revision)throw Error('실행 중인 서버와 현재 작업 커밋이 다릅니다. 다시 시작해 주세요.');
    console.log(JSON.stringify({operator,health,nodeVersion:process.versions.node},null,2));return;
  }
  if(command!=='start')throw Error('사용법: pnpm dev:preview [start|build|check] --operator codex|claude');
  if(!args.includes('--skip-build'))await build();
  const stamp=JSON.parse(await readFile(resolve(local,'build.json'),'utf8'));
  const identity=sourceIdentity();
  if(stamp.revision!==identity.revision||stamp.changes!==identity.changes||stamp.nodeVersion!==process.versions.node)throw Error('코드·런타임이 바뀌었습니다. --skip-build 없이 다시 실행해 주세요.');
  const env=await runtimeEnv();
  const target=new URL(env.KO_PREVIEW_DATABASE_URL);
  const dbName=target.pathname.slice(1);target.pathname='/postgres';
  const control=new Pool({connectionString:target.href,connectionTimeoutMillis:10_000});
  try {
    if(!(await control.query('SELECT 1 FROM pg_database WHERE datname=$1',[dbName])).rowCount)
      await control.query(`CREATE DATABASE "${dbName}"`);
  } finally {await control.end();}
  console.log(`개발 서버: ${operator} · PostgreSQL · 비공개 포함${env.KO_PREVIEW_UNLOCK_HIDDEN==='0'?'':' · 비활성 테스트 허용'}`);
  console.log(env.KO_PREVIEW_MIRROR_FILE?'지정한 콘텐츠 사본을 사용합니다. 파일의 생성 시각을 확인해 주세요.':'운영 콘텐츠는 시작할 때 새로 복사합니다. 운영 계정·재화는 복사하지 않습니다.');
  // 이 서버만 종료한다. 다른 작업자의 프로세스나 공유 DB는 건드리지 않는다.
  const child=spawn(process.execPath,['artifacts/api-server/dist-sprite-preview/index.mjs'],{cwd:root,env,stdio:'inherit'});
  for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>child.kill(signal));
  child.once('exit',code=>{process.exitCode=code??1;});
  child.once('error',error=>{console.error(error.message);process.exitCode=1;});
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
