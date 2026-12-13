import {previousMonth} from './benefits.js';
import {monthKey} from '../data/cards.js';

export const labels={add:'금액 추가',set:'누적 실적 설정',previous:'전월 실적 설정',undo:'되돌리기'};
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999999;
export function validLog(l){
 return l && typeof l.id==='string' && typeof l.card_id==='string' &&
 Object.hasOwn(labels,l.action) && ['app','agent'].includes(l.source) &&
 Number.isSafeInteger(l.delta_krw) && typeof l.memo==='string' && typeof l.created_at==='string' && /^\d{4}-\d{2}$/.test(l.month) &&
 [l.before_value,l.after_value].every(n=>n===null||valid(n));
}
function value(c,month){
 return month===c.monthKey?c.currentSpentKRW:c.history[month]??null;
}
export function canUndo(data,log){
 const c=data.cards.find(c=>c.id===log.card_id);
 return c && log.action!=='undo' && [monthKey(),previousMonth()].includes(log.month)
 && data.logs.find(l=>l.card_id===c.id&&l.month===log.month)?.id===log.id
 && value(c,log.month)===log.after_value;
}
export function change(data,id,action,n,memo='',source='app',undo){
 const c=data.cards.find(c=>c.id===id);
 if(!c||c.monthKey!==monthKey()||!Object.hasOwn(labels,action))throw Error('카드와 기준 월을 다시 확인하세요.');
 const month=action==='undo'?undo.month:action==='previous'?previousMonth():c.monthKey;
 const before=value(c,month);
 if(action==='undo'&&!canUndo(data,undo))throw Error('최신 변경만 되돌릴 수 있어요.');
 const after=action==='undo'?undo.before_value:action==='add'?before+n:n;
 if((action==='add'&&(!valid(n)||!n))||(!valid(after)&&!(after===null&&month!==c.monthKey)))throw Error('금액을 확인하세요.');
 if(before===after)throw Error('이미 같은 금액입니다.');
 const next={...c,history:{...c.history}};
 if(month===c.monthKey)next.currentSpentKRW=after;
 else if(after===null)delete next.history[month];
 else next.history[month]=after;
 const log={id:crypto.randomUUID(),card_id:id,action,month,source,memo:memo.trim().slice(0,160),
 before_value:before,after_value:after,delta_krw:(after??0)-(before??0),created_at:new Date().toISOString()};
 return {...data,cards:data.cards.map(x=>x===c?next:x),logs:[log,...(data.logs||[])].slice(0,50)};
}
