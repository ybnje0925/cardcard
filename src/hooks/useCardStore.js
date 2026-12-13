import {useEffect,useState} from 'react';
import {loadData,rollover,STORAGE_KEY} from '../utils/storage';
import {monthKey} from '../data/cards';

export function useCardStore(cloud){
 const [error,setError]=useState('');
 const [local,setLocal]=useState(()=>{if(!cloud)try{return loadData();}catch{return null;}});
 const data=cloud?cloud.row.data:local;
 function persist(next,eventId){
  if(cloud)return cloud.save(next,eventId);
  try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));setLocal(next);setError('');return true;}
  catch{setError('저장할 수 없습니다. 브라우저 저장 공간을 확인하세요.');return false;}
 }
 useEffect(()=>{if(!cloud&&local)persist(local);},[]);
 useEffect(()=>{
  function tick(){
   if(data?.cards.some(c=>c.monthKey<monthKey())&&!cloud?.offline&&!cloud?.busy)persist(rollover(data));
  }
  const timer=setInterval(tick,60000);
  window.addEventListener('focus',tick);
  return ()=>{clearInterval(timer);window.removeEventListener('focus',tick);};
 },[data,cloud]);
 function update(fn){
  const next=fn(rollover(data));
  const event=next.logs?.[0];
  return persist(next,event&&event.id!==data.logs?.[0]?.id?event.id:null);
 }
 return {data,setData:persist,update,error};
}
