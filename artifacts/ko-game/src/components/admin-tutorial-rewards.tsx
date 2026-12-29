import {useEffect,useState} from 'react';
import {requestJson} from '@/lib/client-request';
import {Field,Grid,Notice,Panel,SaveLine,useAutosave} from './admin-kit';
import {LESSONS} from './tutorial/lesson-engine';
type Config={normalPackId:string;championPackId:string;packs:{id:string;name:string;normalEligible:boolean;championEligible:boolean}[]};
/** 튜토리얼을 끝내면 주는 팩. 고르면 바로 저장된다. */
export function TutorialRewardsAdmin(){
 const [config,setConfig]=useState<Config|null>(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 const url=import.meta.env.BASE_URL.replace(/\/$/,'')+'/api/tutorial/admin-config';
 useEffect(()=>{let active=true;requestJson<Config>(url).then(c=>{if(active){setConfig(c);setError('');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[url,attempt]);
 const save=useAutosave(config?'tutorial-rewards':null,config&&{normalPackId:config.normalPackId,championPackId:config.championPackId},async body=>{
  if(!body.normalPackId||!body.championPackId)throw new Error('두 팩을 모두 골라 주세요.');
  await requestJson(url,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 },300);
 return <Panel title="튜토리얼 보상" right={<SaveLine state={save.state} idle=""/>} hint={`튜토리얼 ${LESSONS.length}개를 하나 끝낼 때마다 일반 팩 3개, 모두 끝내면 챔피언 팩 1개를 줘요. 계정마다 한 번만 받아요.`}>
  {config?<Grid>{([['normalPackId','하나 끝낼 때마다 주는 팩','normalEligible'],['championPackId','모두 끝내면 주는 팩','championEligible']] as const).map(([field,label,eligibility])=><Field key={field} label={label}>
   <select aria-label={(field==='normalPackId'?'노멀팩':'확정 챔피언팩')+' 보상 연결'} value={config[field]} onChange={e=>setConfig({...config,[field]:e.target.value})}><option value="">팩 고르기</option>{config.packs.filter(p=>p[eligibility]).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
  </Field>)}</Grid>:!error&&<p role="status" className="ak-hint">불러오는 중…</p>}
  {error&&<Notice tone="error">{error}{!config&&<> <button type="button" className="kst-link" onClick={()=>setAttempt(n=>n+1)}>다시 불러오기</button></>}</Notice>}
 </Panel>;
}
