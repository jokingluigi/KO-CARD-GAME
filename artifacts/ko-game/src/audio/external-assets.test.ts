import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {externalSound,pickSound,soundVariants} from './external-assets';
import {MIX_LOOPS,MIX_VARIANTS} from './ko-mix-list';
const pub=new URL('../../public/',import.meta.url),mix=new URL('vendor/ko-mix/',pub);
const file=(url:string)=>new URL(url.replace(/^\/game\//,''),pub);

test('소리 묶음은 전부 출처가 적힌 CC0 이고 파일이 바뀌지 않았다',()=>{
 const m=JSON.parse(readFileSync(new URL('manifest.json',mix),'utf8')) as {sources:Record<string,{license:string[];url:string;author:string}>;files:{file:string;sha256:string;license:string;sources:string[]}[]};
 const onDisk=readdirSync(mix).filter(f=>f.endsWith('.mp3')).sort();
 assert.deepEqual(m.files.map(f=>f.file).sort(),onDisk);
 for(const s of Object.values(m.sources)){assert.deepEqual(s.license,['CC0']);assert.match(s.url,/^https:/);assert.ok(s.author);}
 for(const f of m.files){assert.equal(f.license,'CC0-1.0');for(const s of f.sources)assert.ok(m.sources[s],s);assert.equal(createHash('sha256').update(readFileSync(new URL(f.file,mix))).digest('hex'),f.sha256,f.file);}
});

test('이름표의 변주 개수와 실제 파일이 맞는다',()=>{
 let n=0;
 for(const name of Object.keys(MIX_VARIANTS))for(const url of soundVariants(`/game/vendor/ko-mix/${name}.mp3`)){n++;assert.ok(existsSync(file(url)),url);}
 assert.equal(n,readdirSync(mix).filter(f=>f.endsWith('.mp3')).length);
 for(const name of Object.keys(MIX_LOOPS))assert.ok(MIX_VARIANTS[name],name);
});

test('게임 코드가 부르는 옛 소리 이름은 하나도 빠짐없이 새 파일로 이어진다',()=>{
 const src=new URL('../',import.meta.url),seen=new Set<string>();
 const walk=(dir:URL)=>{for(const e of readdirSync(dir,{withFileTypes:true})){const u=new URL(e.name+(e.isDirectory()?'/':''),dir);if(e.isDirectory())walk(u);else if(/\.tsx?$/.test(e.name)&&!/\.test\./.test(e.name)&&e.name!=='external-assets.ts')for(const m of readFileSync(u,'utf8').matchAll(/[\w-]+\.(?:wav|ogg)\b|[\w-]+\.mp3\b/g))seen.add(m[0]);}};
 walk(src);
 const own=[...seen].filter(f=>!/^(?:-|audio)/.test(f));
 assert.ok(own.length>60);
 for(const f of own){
  const hit=['/game/sfx/','/game/vendor/ko-mix/'].map(p=>externalSound(p+f)).find(u=>u.includes('/ko-mix/')&&existsSync(file(u)));
  assert.ok(hit,`${f} 에 이어진 새 소리가 없다`);
 }
});

test('기본 소리는 새 파일로, 관리자가 올린 소리는 그대로',()=>{
 for(const u of ['/game/sfx/combat-hit-1-2.wav?v=1','/game/vendor/kenney/../hs-mixes/armor.wav','/game/vendor/ko-synth/crowd-roar.mp3','/game/vendor/kenney/rpg/knife_slice.ogg','/sfx/heal.wav','./sfx/heal.wav'])assert.match(externalSound(u),/vendor\/ko-mix\/[\w-]+\.mp3$/);
 for(const u of ['/api/storage/objects/uploads/audio/custom.wav','https://cdn.example.com/mysfx/heal.wav','/combat-finisher.wav'])assert.equal(externalSound(u),u);
});

test('변주가 있는 소리는 똑같은 파일이 연달아 나오지 않고, 받아 둔 것부터 고른다',()=>{
 let before='';
 for(let i=0;i<40;i++){const now=pickSound('/game/sfx/combat-hit-6-9.wav');assert.notEqual(now,before);before=now;}
 const only=soundVariants('/game/sfx/combat-hit-6-9.wav')[1]!;
 for(let i=0;i<5;i++)assert.equal(pickSound('/game/sfx/combat-hit-6-9.wav',f=>f===only),only);
});

test('무기 50종은 모두 자기 소리가 있다',()=>{
 const code=readFileSync(new URL('../components/signature-fx/strikes.ts',import.meta.url),'utf8');
 const names=[...code.matchAll(/sound: W\('(\w+)'/g)].map(m=>m[1]!);
 assert.equal(names.length,50);assert.ok(new Set(names).size>=42);
 for(const n of names)assert.ok((MIX_VARIANTS['w-'+n]??0)>=2,n);
});
