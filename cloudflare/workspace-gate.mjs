// One gate per BrowserWorkspace. A queued caller owns its Request and I/O.
// Only a slot is handed off, never a Request, callback or RPC stub.
export class WorkspaceGate {
  active=0;
  waiting=[];
  constructor({waitMs=10000,maxWaiting=6}={}){
    this.waitMs=waitMs;
    this.maxWaiting=maxWaiting;
  }
  async enter(queue=false, signal){
    if(signal?.aborted)return 'aborted';
    if(this.active<3){this.active++;return 'ready';}
    if(!queue||this.waiting.length>=this.maxWaiting)return 'full';
    let timer,abort;
    try{
      const status=await new Promise(resolve=>{
        const leave=reason=>{
          const index=this.waiting.indexOf(ticket);
          if(index<0)return;
          this.waiting.splice(index,1);
          resolve(reason);
        };
        const ticket={resolve,until:Date.now()+this.waitMs,signal};
        this.waiting.push(ticket);
        timer=setTimeout(()=>leave('timeout'),this.waitMs);
        abort=()=>leave('aborted');
        signal?.addEventListener('abort',abort,{once:true});
      });
      if(status==='ready'&&signal?.aborted){this.release();return 'aborted';}
      return status;
    }finally{
      clearTimeout(timer);
      signal?.removeEventListener('abort',abort);
    }
  }
  release(){
    while(this.waiting.length){
      const next=this.waiting.shift();
      if(next.signal?.aborted)next.resolve('aborted');
      else if(next.until<=Date.now())next.resolve('timeout');
      else{next.resolve('ready');return;}
    }
    this.active--;
  }
}
