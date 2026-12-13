import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import './styles.css';
const root=createRoot(document.getElementById('root'));
if(import.meta.env.VITE_CARDCARD_PROXY||import.meta.env.VITE_SUPABASE_URL||import.meta.env.VITE_SUPABASE_ANON_KEY||import.meta.env.VITE_OWNER_EMAIL){
 root.render(<main className="app">로그인 확인 중…</main>);
 import('./Cloud').then(({default:Cloud})=>root.render(<Cloud/>))
  .catch(()=>root.render(<main className="app" role="alert">로그인 화면을 불러오지 못했습니다. 연결을 확인하고 새로고침하세요.</main>));
}else root.render(<App/>);
if('serviceWorker' in navigator && import.meta.env.PROD)window.addEventListener('load',()=>navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error));
