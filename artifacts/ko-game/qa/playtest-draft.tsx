import React from 'react';
import {createRoot} from 'react-dom/client';
import {AdminDraftManager} from '../src/components/admin-draft-manager';
import {DEFAULT_DRAFT_CONFIG} from '../../../lib/game-engine/src/draft/domain';
import {definitions,champions} from './playtest-common-fixture';
import '../src/index.css';
if(import.meta.env.DEV){
 const settings={enabled:true,config:DEFAULT_DRAFT_CONFIG,cards:definitions,champions,poolError:null,currentId:'finished'};
 const view={id:'finished',mode:'AI',phase:'FINISHED',version:1,serverTime:Date.now(),seat:0,
 own:{deck:definitions.flatMap(d=>[d.id,d.id,d.id]),offers:[],ready:true,championId:champions[0].id},
 opponent:{name:'QA',picks:25,ready:true,championId:champions[1].id,deck:definitions.flatMap(d=>[d.id,d.id,d.id])},
 cards:definitions,champions,config:DEFAULT_DRAFT_CONFIG,recap:null,result:{won:true,winnerName:'QA',turns:22,highlights:[]}};
 Object.assign(window,{__draftQa:{settings,view}});
 createRoot(document.getElementById('root')!).render(<AdminDraftManager administration={false}/>);
}
