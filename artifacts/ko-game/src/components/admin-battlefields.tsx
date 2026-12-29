import {useEffect,useRef,useState} from 'react';
import {useLocation} from 'wouter';
import {parseBattlefieldRules,reviewedBattlefieldEffect,type BattlefieldCatalog,type BattlefieldRule} from '../../../../lib/game-engine/src/battlefield-catalog';
import {fetchBattlefieldCatalog,saveBattlefieldCatalog} from '@/lib/battlefield-client';
import {Button,Chip,EditorPane,Field,Grid,ListPane,ListRow,Notice,NumberInput,Panel,Split,Toggle,errorText,matchesSearch,useMobileEditing} from './admin-kit';
import {adminConfirm} from './admin-confirm';
import {confirmDiscardAdminDraft,useAdminDraftGuard} from './admin-editor-sections';
import './admin-card-studio.css';

export function AdminBattlefields(){
 const [,navigate]=useLocation();
 const [catalog,setCatalog]=useState<BattlefieldCatalog|null>(null),[rules,setRules]=useState<BattlefieldRule[]|null>(null);
 const [selected,setSelected]=useState(''),[query,setQuery]=useState(''),[saving,setSaving]=useState(false),[loading,setLoading]=useState(true);
 const [error,setError]=useState(''),[message,setMessage]=useState(''),[baseline,setBaseline]=useState(0);
 const mounted=useRef(true),generation=useRef(0);
 const [show,setShow]=useState<'all'|'on'|'off'|'wait'>('all');
 const mobile=useMobileEditing();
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
  change([...(rules??[]),rule]);setSelected(rule.id);setQuery('');setShow('all');mobile.open();
 }
 async function save(){
  if(!catalog||!rules||saving)return;
  setSaving(true);setError('');setMessage('');
  try{const next=await saveBattlefieldCatalog({revision:catalog.revision,rules:parseBattlefieldRules(rules)});if(!mounted.current)return;setCatalog(next);setRules(next.rules);setBaseline(n=>n+1);setMessage('저장했어요. 새로 시작하는 전장 경기부터 나와요.');}
  catch(reason){if(mounted.current)setError(errorText(reason,'저장하지 못했습니다. 수정 내용은 유지됩니다.'));}
  finally{if(mounted.current)setSaving(false);}
 }
 let validation='';if(rules){try{parseBattlefieldRules(rules);}catch(reason){validation=errorText(reason,'입력값을 확인해 주세요.');}}
 const current=rules?.find(rule=>rule.id===selected),enabled=rules?.filter(rule=>rule.enabled&&rule.effect)??[];
 const total=enabled.reduce((sum,rule)=>sum+rule.weight,0);
 const stateOf=(rule:BattlefieldRule)=>!rule.effect?'wait':rule.enabled?'on':'off';
 const shown=(rules??[]).filter(rule=>(show==='all'||stateOf(rule)===show)&&matchesSearch(query,rule.name,rule.text));
 const original=catalog?.rules.find(rule=>rule.id===selected);
 const LABEL={on:'나옴',off:'꺼짐',wait:'구현 대기'} as const,TONE={on:'on',off:'off',wait:'warn'} as const;
 const counts=(kind:'on'|'off'|'wait')=>(rules??[]).filter(rule=>stateOf(rule)===kind).length;
 const status=saving?'저장 중…':validation?`⚠ ${validation}`:dirty?'저장을 눌러야 게임에 나와요':message||'저장된 상태예요';
 return <div className="ak-page" data-testid="admin-battlefields">
  {error&&<Notice tone="error">{error}</Notice>}{message&&!mobile.editing&&<Notice tone="ok">{message}</Notice>}
  {!loading&&rules&&!enabled.length&&<Notice tone="warn">지금 나오는 전장이 하나도 없어요. 하나 이상 켜야 전장 모드를 할 수 있어요.</Notice>}
  {loading&&!rules&&<p className="text-sm text-neutral-400">불러오는 중…</p>}
  {rules&&<fieldset disabled={saving||loading} className="min-w-0 border-0 p-0"><Split editing={mobile.editing}
   list={<ListPane search={query} onSearch={setQuery} placeholder="전장 이름이나 효과로 찾기" count={`${rules.length}개 · 게임에 나오는 것 ${enabled.length}개`}
    actions={<><button type="button" disabled={rules.length>=100} onClick={()=>add()}>+ 새 전장</button></>}
    filters={<>{([['all','전체'],['on',`나옴 ${counts('on')}`],['off',`꺼짐 ${counts('off')}`],['wait',`구현 대기 ${counts('wait')}`]] as const).map(([id,label])=><Chip key={id} on={show===id} onClick={()=>setShow(id)}>{label}</Chip>)}
     {!mobile.editing&&<><Button disabled={dirty||!enabled.length} onClick={()=>navigate('/ai-match?mode=battlefield')}>전장 모드 해 보기</Button><Button onClick={()=>void (async()=>{if(await confirmDiscardAdminDraft(dirty))void load();})()}>새로 불러오기</Button></>}</>}>
    {shown.map(rule=><ListRow key={rule.id} selected={rule.id===selected&&mobile.editing} onClick={()=>{setSelected(rule.id);mobile.open();}} title={rule.name} sub={rule.text||'효과 글이 없어요'} badge={LABEL[stateOf(rule)]} tone={TONE[stateOf(rule)]}/>)}
   </ListPane>}
   editor={<EditorPane onBack={()=>mobile.back()} status={<div className="ak-save" data-kind={validation?'error':dirty?'dirty':message?'saved':'idle'} role="status">{status}</div>}
    right={<><Button kind="primary" disabled={!dirty||!!validation} onClick={()=>void save()}>{saving?'저장 중…':'저장'}</Button></>}>
    {current&&<>
     <Panel>
      <Field label="전장 이름"><input aria-label="전장 이름" maxLength={80} value={current.name} onChange={event=>patch({name:event.target.value})}/></Field>
      <Field label="효과 글" hint="누구에게, 언제, 무슨 일이 생기는지 적어 주세요. 예) 자기 턴 종료에 손패의 모든 선수에게 +2/+1을 부여합니다.">
       <textarea aria-label="전장 효과 글" maxLength={3000} rows={5} value={current.text} onChange={event=>{const text=event.target.value,effect=reviewedBattlefieldEffect(text);patch({text,effect,enabled:effect?current.enabled:false});}}/>
      </Field>
      {current.effect?<Notice tone="ok">이 글대로 게임에서 작동해요.</Notice>
       :<Notice tone="warn">이 글은 아직 게임에 만들어지지 않았어요. 저장한 뒤 전장 이름을 알려 주시면 만들어 드려요.{original?.effect&&original.text!==current.text&&<> 원래 글은 작동하고 있었어요. <button type="button" className="kst-link" onClick={()=>patch({text:original.text,effect:original.effect,enabled:original.enabled})}>원래 글로 되돌리기</button></>}</Notice>}
     </Panel>
     <Panel title="얼마나 자주 나올까요?">
      <fieldset disabled={!current.effect} className="border-0 p-0"><Toggle checked={current.enabled} label="게임에 나와요" hint={current.effect?'새로 시작하는 경기부터 바뀌어요.':'효과가 만들어진 뒤에 켤 수 있어요.'} onChange={enabled=>patch({enabled})}/></fieldset>
      <Grid><Field label="나올 비중" hint={current.enabled&&total?`지금 설정이면 약 ${(current.weight/total*100).toFixed(1)}% 확률로 나와요.`:'1~100. 숫자가 같으면 같은 확률로 나와요.'}><NumberInput ariaLabel="나올 비중" min={1} max={100} value={current.weight} onChange={weight=>patch({weight})}/></Field>
      <div className="ak-quest-preview" data-testid="battlefield-effect-preview"><b>{current.name}</b><p style={{whiteSpace:'pre-wrap'}}>{current.text||'아직 효과 글이 없어요.'}</p></div></Grid>
     </Panel>
     <div className="ak-row-actions"><Button disabled={rules.length>=100} onClick={()=>add(current)}>복사해서 새로 만들기</Button><Button kind="danger" onClick={()=>void (async()=>{if(!await adminConfirm(`‘${current.name}’ 전장을 지울까요? 저장을 누르면 다음 경기부터 안 나와요.`))return;change(rules.filter(rule=>rule.id!==selected));mobile.back();})()}>전장 지우기</Button></div>
    </>}
   </EditorPane>}/></fieldset>}
  {dirty&&!mobile.editing&&<div className="kcb-float"><b>저장 안 한 내용이 있어요</b><Button kind="primary" disabled={saving||!!validation} onClick={()=>void save()}>{saving?'저장 중…':'저장'}</Button>{validation&&<p data-tone="error">{validation}</p>}</div>}
 </div>;
}
