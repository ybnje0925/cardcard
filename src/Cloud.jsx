import {useEffect,useRef,useState} from 'react';
import {createClient} from '@supabase/supabase-js';
import App from './App';
import {loadData,STORAGE_KEY,validateData} from './utils/storage';
import {seedData} from './data/cards';

import {cloudTransport} from './utils/cloudTransport';
const proxy=import.meta.env.VITE_CARDCARD_PROXY;
const url=proxy?location.origin:import.meta.env.VITE_SUPABASE_URL;
const key=proxy?'cardcard':import.meta.env.VITE_SUPABASE_ANON_KEY;
const email=proxy?'owner@cardcard.invalid':import.meta.env.VITE_OWNER_EMAIL;
let client;
if(url&&key&&email){
 try{client=createClient(url,key,{global:proxy?{fetch:cloudTransport}:{},auth:{storageKey:'cardcard-auth-'+new URL(url).hostname,detectSessionInUrl:false}});}catch{}
}
export default function Cloud(){
 const [user,setUser]=useState(undefined);
 const [error,setError]=useState('');
 useEffect(()=>{
  if(!client)return;
  const {data}=client.auth.onAuthStateChange((_,session)=>{
   setUser(session?.user&&(proxy||session.user.email?.toLowerCase()===email.toLowerCase())?session.user.id:null);
  });
  return ()=>data.subscription.unsubscribe();
 },[]);
 async function login(e){
  e.preventDefault();
  setError('로그인 중…');
  const {error}=await client.auth.signInWithPassword({email,password:e.currentTarget.password.value});
  setError(error?'로그인에 실패했습니다. 비밀번호와 연결 상태를 확인하세요.':'');
 }

 if(!client)return <main className="app" role="alert">클라우드 연결 설정을 확인하세요. URL, 공개 키, 계정 이메일이 필요합니다.</main>;
 if(user)return <Workspace key={user} user={user}/>;
 return <main className="app"><h1>내 카드</h1>{user===undefined?'로그인 확인 중…':
 <form className="panel" onSubmit={login}><label className="field">비밀번호<input name="password" type="password" autoComplete="current-password" required/></label>
 <button className="primary">로그인</button><p role="status">{error}</p></form>}</main>;
}

function Workspace({user}){
 const cache='cardcard:'+url+':'+user;
 const [row,setRow]=useState(null),[status,setStatus]=useState('loading'),[message,setMessage]=useState('');
 const [generation,reset]=useState(0);
 const current=useRef(null),writing=useRef(false),sequence=useRef(0);
 function accept(next,external){
  if(external&&current.current&&current.current.revision!==next.revision){
   reset(n=>n+1);
   setMessage('다른 기기의 변경을 불러왔습니다. 입력 중이던 내용은 다시 확인하세요.');
  }
  current.current=next;
  setRow(next);
  setStatus('ready');
  try{localStorage.setItem(cache,JSON.stringify(next));}catch{setMessage('오프라인 사본을 저장하지 못했습니다.');}
 }
 async function refresh(){
  if(writing.current)return;
  const ticket=++sequence.current;
  try{
   const result=await client.from('cardcard_state').select('data,revision').eq('user_id',user).maybeSingle();
   if(ticket!==sequence.current)return;
   if(result.error)throw {...result.error,status:result.status};
   if(!result.data){
    if(current.current)throw Error('missing');
    setStatus('empty');return;
   }
   accept({...result.data,data:validateData(result.data.data)},true);
  }catch(e){
   if(ticket!==sequence.current)return;
   if(!navigator.onLine||e.status===0||/fetch|network/i.test(e.message)){
    try{
     const saved=current.current||JSON.parse(localStorage.getItem(cache));
     if(saved){setRow({...saved,data:validateData(saved.data)});setStatus('offline');return;}
    }catch{}
   }
   setStatus('failed');
  }
 }
 useEffect(()=>{
  refresh();
  const channel=!proxy&&client.channel('cardcard:'+user).on('postgres_changes',
   {event:'*',schema:'public',table:'cardcard_state',filter:'user_id=eq.'+user},refresh)
   .subscribe(s=>{if(s==='SUBSCRIBED')refresh();});
  const timer=setInterval(()=>{if(!document.hidden)refresh();},proxy?15000:60000);
  const events=['focus','online','offline'];
  events.forEach(name=>window.addEventListener(name,refresh));
  return ()=>{sequence.current++;clearInterval(timer);if(channel)client.removeChannel(channel);events.forEach(name=>window.removeEventListener(name,refresh));};
 },[user]);
 async function save(data,eventId=null){
  if(writing.current||row!==current.current||!navigator.onLine||!['ready','empty'].includes(status)){
   setMessage('저장할 수 없습니다. 연결과 최신 기록을 확인하세요.');return false;
  }
  writing.current=true;sequence.current++;setStatus('saving');setMessage('');
  try{
   const result=await client.rpc('cardcard_save',{expected:row?.revision??0,payload:data,event_id:eventId});
   if(result.error||!result.data)throw result.error;
   accept({data,revision:result.data},false);
   return true;
  }catch(e){
   const warning=e?.message==='revision_conflict'?'다른 기기가 먼저 저장했습니다. 최신 기록을 확인하고 다시 입력하세요.':'저장 결과를 확인하지 못했습니다. 다시 입력하기 전에 이력을 확인하세요.';
   reset(n=>n+1);writing.current=false;await refresh();setMessage(warning);return false;
  }finally{writing.current=false;}
 }
 function initialize(migrate){
  try{save(migrate?loadData():validateData(seedData()));}catch{setMessage('이 기기의 기존 데이터를 읽을 수 없습니다. 원본은 보존됩니다.');}
 }
 async function logout(){
  const {error}=await client.auth.signOut({scope:'local'});
  if(error)setMessage('로그아웃에 실패했습니다. 연결을 확인하세요.');
  else localStorage.removeItem(cache);
 }
 const busy=status==='saving',offline=status==='offline';
 return <><div className="sync-bar"><span role="status">{{loading:'동기화 중…',saving:'저장 중…',ready:'클라우드 동기화 완료',offline:'오프라인 사본 · 읽기 전용',failed:'동기화 실패',empty:'클라우드 기록 없음'}[status]}</span>
 <button disabled={busy} onClick={refresh}>새로고침</button><button disabled={busy} onClick={logout}>로그아웃</button></div>
 {message&&<div className="sync-alert" role="alert">{message}<button onClick={()=>setMessage('')}>닫기</button></div>}
 {status==='empty'&&<main className="app"><h1>첫 동기화</h1><p>기존 기록이 있는 기기에서 먼저 업로드하세요. 다른 기기라면 업로드 후 새로고침하세요.</p>
 {localStorage.getItem(STORAGE_KEY)&&<button className="primary" onClick={()=>initialize(true)}>이 기기의 기록 업로드</button>}
 <button className="secondary" onClick={()=>initialize(false)}>빈 기록으로 새로 시작</button></main>}
 {row&&['ready','saving','offline'].includes(status)&&<div inert={busy}><App key={generation} cloud={{row,save,offline,busy}}/></div>}</>;
}
