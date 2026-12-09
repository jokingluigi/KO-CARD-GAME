import {useEffect,useRef,useState} from 'react';
import {useLocation} from 'wouter';
import {parseBattlefieldRules,reviewedBattlefieldEffect,type BattlefieldCatalog,type BattlefieldRule} from '../../../../lib/game-engine/src/battlefield-catalog';
import {fetchBattlefieldCatalog,saveBattlefieldCatalog} from '@/lib/battlefield-client';
import {Button,Field,Notice,NumberInput,Panel,Toggle,errorText} from './admin-kit';
import {adminConfirm} from './admin-confirm';
import {confirmDiscardAdminDraft,useAdminDraftGuard} from './admin-editor-sections';

export function AdminBattlefields(){
 const [,navigate]=useLocation();
 const [catalog,setCatalog]=useState<BattlefieldCatalog|null>(null),[rules,setRules]=useState<BattlefieldRule[]|null>(null);
 const [selected,setSelected]=useState(''),[query,setQuery]=useState(''),[saving,setSaving]=useState(false),[loading,setLoading]=useState(true);
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[baseline,setBaseline]=useState(0);
 const mounted=useRef(true),generation=useRef(0);
 const dirty=useAdminDraftGuard(rules!==null,rules,String(baseline));
 async function load(){
  const request=++generation.current;setLoading(true);setError('');
  try{const value=await fetchBattlefieldCatalog();if(!mounted.current||request!==generation.current)return;setCatalog(value);setRules(value.rules);setSelected(current=>value.rules.some(rule=>rule.id===current)?current:value.rules[0]?.id??'');setBaseline(n=>n+1);setMessage('');}
  catch(reason){if(mounted.current&&request===generation.current)setError(errorText(reason,'전장 설정을 불러오지 못했습니다.'));}
  finally{if(mounted.current&&request===generation.current)setLoading(false);}
 }
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;generation.current++;};},[]);
 function change(next:BattlefieldRule[]){setRules(next);setError('');setMessage('');}
 function patch(value:Partial<BattlefieldRule>){change((rules??[]).map(rule=>rule.id===selected?{...rule,...value}:rule));}
 function add(copy?:BattlefieldRule){
  const rule:BattlefieldRule={id:crypto.randomUUID(),name:copy?`${copy.name.slice(0,74)} 복사`:'새 전장',text:copy?.text??'',enabled:false,weight:copy?.weight??1,effect:copy?.effect?{...copy.effect}:null};
  change([...(rules??[]),rule]);setSelected(rule.id);setQuery('');
 }
 async function save(){
  if(!catalog||!rules||saving)return;
  setSaving(true);setError('');setMessage('');
  try{const next=await saveBattlefieldCatalog({revision:catalog.revision,rules:parseBattlefieldRules(rules)});if(!mounted.current)return;setCatalog(next);setRules(next.rules);setBaseline(n=>n+1);setMessage('저장했습니다. 새로 시작하는 전장 경기부터 적용됩니다.');}
  catch(reason){if(mounted.current)setError(errorText(reason,'저장하지 못했습니다. 수정 내용은 유지됩니다.'));}
  finally{if(mounted.current)setSaving(false);}
 }
 let validation='';if(rules){try{parseBattlefieldRules(rules);}catch(reason){validation=errorText(reason,'입력값을 확인해 주세요.');}}
 const current=rules?.find(rule=>rule.id===selected),enabled=rules?.filter(rule=>rule.enabled&&rule.effect)??[];
 const total=enabled.reduce((sum,rule)=>sum+rule.weight,0);
 const shown=rules?.filter(rule=>`${rule.name} ${rule.text}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))??[];
 return <div className="ak-page" data-testid="admin-battlefields">
  <Notice>원하는 전장 효과를 글로 적고 저장한 뒤 구현을 요청해 주세요. 구현 대기인 효과는 추첨에 들어가지 않습니다. 효과 글을 바꾸면 추첨에서 제외됩니다. 진행 중인 경기는 유지됩니다.</Notice>
  {error&&<Notice tone="error">{error}</Notice>}{message&&<Notice tone="ok">{message}</Notice>}
  <div className="ak-row-actions">
   <Button disabled={saving||loading} onClick={()=>void (async()=>{if(await confirmDiscardAdminDraft(dirty))void load();})()}>새로 불러오기</Button>
   <Button disabled={saving||loading||!rules||rules.length>=100} onClick={()=>add()}>전장 추가</Button>
   <Button kind="primary" disabled={saving||loading||!dirty||!!validation} onClick={()=>void save()}>{saving?'저장 중…':'전장 설정 저장'}</Button>
   <Button disabled={saving||loading||dirty||!enabled.length} onClick={()=>navigate('/ai-match?mode=battlefield')}>저장된 설정으로 테스트</Button>
   <span className="text-sm text-neutral-400" role="status">{loading?'불러오는 중…':`${enabled.length}/${rules?.length??0}개 추첨 포함${dirty?' · 저장하지 않은 변경 있음':''}`}</span>
  </div>
  {validation&&<Notice tone="error">{validation}</Notice>}
  {!loading&&rules&&!enabled.length&&<Notice tone="warn">추첨에 포함된 전장이 없습니다. 구현이 끝난 전장을 하나 이상 켜야 테스트할 수 있습니다.</Notice>}
  {rules&&<fieldset disabled={saving||loading} className="grid min-w-0 gap-4 border-0 p-0 lg:grid-cols-[minmax(220px,300px)_minmax(0,1fr)]">
   <Panel title="전장 목록" hint="구현이 끝난 전장만 추첨에 넣을 수 있습니다.">
    <input aria-label="전장 검색" className="ak-search mb-3 w-full" placeholder="이름·효과 검색" value={query} onChange={event=>setQuery(event.target.value)}/>
    <div className="flex max-h-80 flex-col gap-2 overflow-y-auto" aria-label="등록된 전장">
     {shown.map(rule=><button type="button" key={rule.id} aria-label={`전장 선택: ${rule.name}`} aria-pressed={rule.id===selected} className={`flex min-h-11 shrink-0 flex-col gap-1 rounded border p-3 text-left ${rule.id===selected?'border-amber-500 bg-amber-950/30':'border-neutral-700'}`} onClick={()=>setSelected(rule.id)}><strong className="block break-words">{rule.name}</strong><small className="block text-xs leading-5">{rule.effect?(rule.enabled?'구현 완료 · 추첨 포함':'구현 완료 · 추첨 제외'):'구현 대기 · 추첨 제외'}</small></button>)}
     {!shown.length&&<p className="text-sm text-neutral-400">해당 전장이 없습니다.</p>}
    </div>
   </Panel>
   {current?<Panel title="전장 편집" hint="카드 효과처럼 원하는 규칙을 자유롭게 적어 주세요. 글 저장과 효과 구현은 별도입니다.">
    <div className="space-y-4">
     <Field label="전장 이름"><input aria-label="전장 이름" maxLength={80} value={current.name} onChange={event=>patch({name:event.target.value})}/></Field>
     <Field label="전장 효과 글" hint="누구에게, 언제, 어떤 효과가 적용되는지 적어 주세요. 예: 자기 턴 종료에 손패의 모든 선수에게 +2/+1을 부여합니다.">
      <textarea aria-label="전장 효과 글" maxLength={3000} rows={6} value={current.text} onChange={event=>{const text=event.target.value,effect=reviewedBattlefieldEffect(text);patch({text,effect,enabled:effect?current.enabled:false});}}/>
     </Field>
     <Notice tone={current.effect?'ok':'warn'}>{current.effect?'구현 완료: 이 효과 글과 연결된 동작이 있습니다. 추첨에 포함할 수 있습니다.':'구현 대기: 글을 저장한 뒤 이 전장 이름과 함께 구현을 요청해 주세요. 아직 경기에는 적용되지 않습니다.'}</Notice>
     <fieldset disabled={!current.effect} className="border-0 p-0"><Toggle checked={current.enabled} label="추첨에 포함" hint={current.effect?'새로 시작하는 경기부터 적용됩니다.':'효과 구현이 끝난 뒤 켤 수 있습니다.'} onChange={enabled=>patch({enabled})}/></fieldset>
     <Field label="추첨 비중" hint={current.enabled&&total?`현재 설정 기준 약 ${(current.weight/total*100).toFixed(1)}%`:'1~100. 같은 비중이면 같은 확률로 나옵니다.'}><NumberInput ariaLabel="추첨 비중" min={1} max={100} value={current.weight} onChange={weight=>patch({weight})}/></Field>
     <div className="rounded border border-amber-800 bg-black/30 p-4" data-testid="battlefield-effect-preview"><strong className="break-words text-amber-200">{current.name}</strong><p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{current.text||'아직 효과 글이 없습니다.'}</p></div>
     <div className="ak-row-actions"><Button disabled={rules.length>=100} onClick={()=>add(current)}>복사해서 추가</Button><Button kind="danger" onClick={()=>void (async()=>{if(!await adminConfirm(`‘${current.name}’ 전장을 삭제할까요? 저장하면 다음 경기부터 추첨에서 빠집니다. 진행 중인 경기는 유지됩니다.`))return;const next=rules.filter(rule=>rule.id!==selected);change(next);setSelected(next[0]?.id??'');})()}>전장 삭제</Button></div>
    </div>
   </Panel>:<Panel title="전장 편집"><p>위의 전장 추가 버튼을 눌러 새 전장을 만들어 주세요.</p></Panel>}
  </fieldset>}
 </div>;
}
