import React from 'react';import{createRoot}from'react-dom/client';import Collection from '../src/pages/collection';import{spawnSpellDissolve}from'../src/components/spell-dissolve';import '../src/index.css';
if(import.meta.env.DEV){Object.assign(window,{__qaDissolve:spawnSpellDissolve});createRoot(document.getElementById('root')!).render(<Collection/>);}
