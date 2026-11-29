import React from 'react';
import {createRoot} from 'react-dom/client';
import Decks from '../src/pages/decks';
import '../src/index.css';
import { refreshCardFrames } from '../src/lib/card-frames-client';
if(import.meta.env.DEV){
  Object.assign(window,{__refreshDeckQaFrames:refreshCardFrames});
  createRoot(document.getElementById('root')!).render(<Decks/>);
}
