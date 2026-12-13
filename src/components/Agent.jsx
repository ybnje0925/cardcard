import {useState} from 'react';
import {money,remaining,scheduled} from '../utils/finance';
import {previousMonth} from '../utils/benefits';
import {canUndo,labels} from '../utils/spending';
import {OfficialBenefits,officialSummary} from './OfficialBenefits';

const won=n=>n==null?'미확인':money(n)+'원';
export function SpendingForm({card,submit,home=false,disabled=false}){
 const [action,setAction]=useState(home?'set':'add');
 const [amount,setAmount]=useState(home?card.currentSpentKRW:'');
 const [memo,setMemo]=useState('');
 const name=card.displayName;
 async function save(e){
  e.preventDefault();
  if(await submit(card.id,action,Number(amount),memo)){setAmount('');setMemo('');}
 }
 return <form onSubmit={save} data-testid={'spending-'+card.id} aria-label={name+' 실적 수정'}>
 <label className="field">수정 방식<select aria-label={name+' 수정 방식'} value={action} onChange={e=>{setAction(e.target.value);setAmount('');}}>
 <option value="add">+ 금액 추가</option><option value="set">누적 실적 설정</option>{!home&&<option value="previous">전월 실적 설정</option>}</select></label>
 <label className="field">{action==='previous'?previousMonth():card.monthKey} · {labels[action]}
 <div className="amount-field"><input required inputMode="numeric" aria-label={home?'현재 실적':name+' 입력 금액'} value={amount===''?'':money(amount)}
 onChange={e=>{const raw=e.target.value.replaceAll(',','');if(/^\d{0,12}$/.test(raw))setAmount(raw===''?'':Number(raw));}}/><span>원</span></div></label>
 <label className="field">메모 (선택)<input maxLength={160} aria-label={name+' 메모'} value={memo} onChange={e=>setMemo(e.target.value)}/></label>
 <button disabled={disabled} className="primary" aria-label={home?'실적 저장':name+' '+labels[action]}>{home?'실적 저장':labels[action]}</button></form>;
}

export default function Agent({data,submit,calculator,onDetail,offline}){
 const {cards,logs=[]}=data;
 const prev=previousMonth();
 return <div className="agent"><p className="eyebrow">{cards[0].monthKey} · 내 카드</p><h1>한눈에 보기</h1>
 <div className="chips">{['실적','변경 이력','결제 추천','자동결제','공식 혜택'].map((s,i)=><button key={s} className="place-chip" onClick={()=>document.getElementById('part-'+i).scrollIntoView()}>{s}</button>)}</div>
 <h2 id="part-0">카드별 실적</h2>
 {cards.map(c=><section key={c.id} className="panel" data-testid={'card-'+c.id}>
 <h3><span className={'color-dot '+c.visual.theme}/>{c.displayName}</h3>
 <p className="fine">{officialSummary(c)}{c.id==='samsung'&&' · 패키지 '+(c.samsungPackage||'미확인')}</p>
 <div className="stat-line"><span>이번 달 실적</span><b>{won(c.currentSpentKRW)}</b></div>
 <div className="stat-line"><span>목표 / 남은 금액</span><b>{won(c.monthlyGoalKRW)} / {won(remaining(c))}</b></div>
 <div className="stat-line"><span>전월 실적 · {prev}</span><b>{won(c.history[prev])}</b></div>
 <SpendingForm card={c} submit={submit} disabled={offline}/></section>)}
 <h2 id="part-1">최근 변경 이력</h2>
 <section className="panel" data-testid="logs">{!logs.length&&'아직 변경 기록이 없습니다.'}
 {logs.map(l=><div className="change-row" key={l.id}><b>{cards.find(c=>c.id===l.card_id)?.displayName} · {labels[l.action]}</b>
 <p>{l.month} · {won(l.before_value)} → {won(l.after_value)} {l.delta_krw>0?'+':''}{won(l.delta_krw)}</p>
 <small>{new Date(l.created_at).toLocaleString('ko-KR')} · {l.source==='agent'?'에이전트':'앱'} {l.memo}</small>
 {canUndo(data,l)&&<button className="text-button" disabled={offline} onClick={()=>submit(l.card_id,'undo',null,'',l)}>되돌리기</button>}</div>)}</section>
 <h2 id="part-2">결제 추천</h2>{calculator}
 <h2 id="part-3">자동결제</h2>
 <section className="panel">{cards.map(c=><div key={c.id}><h3>{c.displayName}</h3>
 {c.autopayItems.map(a=><p key={a.id}>{a.day}일 · {a.name} · {won(a.amount)} · 실적 {a.inclusion}</p>)}
 <p>실적 포함 예정 {won(scheduled(c))} · 예상 실적 {won(c.currentSpentKRW+scheduled(c))}</p></div>)}
 <b>전체 예상 실적 {won(cards.reduce((s,c)=>s+c.currentSpentKRW+scheduled(c),0))}</b>
 <p className="fine">이미 입력한 자동결제는 중복될 수 있습니다.</p></section>
 <h2 id="part-4">공식 혜택</h2>
 {cards.map(c=><div key={c.id}><h3>{c.displayName}</h3><OfficialBenefits card={c} expanded onEdit={()=>onDetail(c.id)}/></div>)}</div>;
}
