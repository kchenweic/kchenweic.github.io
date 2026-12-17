// 白棋（電腦）戰術補強：搜尋選出的一手如果會馬上被大量提子，換成更安全的一手（不改規則、不改計分）
// White's tactical guard. Never changes the board or the scoring rules.
function chooseWhite(e,b,opts,quick=false){
 const h=new Set(opts.history)
 const preferred=opts.preferred!=null?opts.preferred:(quick?-1:e.genmove(b,2,{...opts,allowPass:false}).move)
 const moves=e.legalMoves(b,2,h)
 if(!moves.length)return -1
 function danger(state,history){
  const seen=new Set(),risks=new Map()
  for(let i=0;i<81;i++)if(state[i]===2&&!seen.has(i)){
   const g=e.groupAt(state,i)
   for(const u of g.stones)seen.add(u)
   if(g.libs.size===1){
    const q=g.libs.values().next().value,reply=e.tryPlay(state,q,1,history)
    if(reply.ok)risks.set(q,reply.captured.length)
   }
  }
  return Math.max(0,...risks.values())
 }
 const risk=danger(b,h)
 const candidates=moves.map(p=>{
  const r=e.tryPlay(b,p,2,h),own=e.groupAt(r.board,p),take=r.captured.length
  const next=new Set(h);next.add(e.keyOf(r.board))
  const loss=danger(r.board,next)
  const safe=own.libs.size>1||loss===0
  const exposed=safe?0:own.stones.length
  const nbr=e.NEI[p]
  const pressure=new Set()
  for(const q of nbr)if(r.board[q]===1){
    const g=e.groupAt(r.board,q)
    if(g.libs.size===1)for(const u of g.stones)pressure.add(u)
  }
  const eye=nbr.every(q=>b[q]===2)
  const dist=Math.hypot(p%9-4,(p/9|0)-4)
  let value=take*2.7-loss*3.3+Math.min(pressure.size,5)*.49-exposed*1.3+
      Math.min(own.libs.size,5)*.13-dist*.09-(eye?14:0)
  if(p===preferred)value+=4.6
  return {p,take,loss,exposed,value,eye}
 })
 const base=candidates.find(a=>a.p===preferred),best=candidates.sort((a,b)=>b.value-a.value)[0]
 if(base){
  // Allow small sacrifices. Reconsider large, immediately avoidable losses.
  if((base.loss>=2&&best.loss<base.loss&&best.value>base.value)||
     (base.exposed>=2&&best.exposed===0&&best.value>base.value)||
     (best.take>=3&&best.value>base.value&&best.loss<=base.loss))return best.p
  return preferred
 }
 if(!quick&&risk===0&&!best.take&&best.eye)return -1
 return best.eye&&!best.take&&risk===0?-1:best.p
}

