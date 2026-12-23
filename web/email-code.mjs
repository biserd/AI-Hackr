// The challenge stays in its HttpOnly cookie. Keep the original page and OAuth request open.
export function bindEmailCode({oauth=false,onVerified}){
  const pick=(normal,alternate)=>document.getElementById(oauth?'oauth-'+(alternate??normal):normal);
  const form=pick('connect-form','login-form'),email=pick('email'),code=pick('sign-in-code','code');
  const step=pick('code-step'),change=pick('change-email'),submit=pick('auth-submit','login-submit');
  const error=pick('connect-error','error'),hint=step.querySelector('.field-note')??document.createElement('p');
  const resend=document.createElement('button');
  hint.className='field-note';
  hint.id=code.id+'-hint';
  hint.setAttribute('role','status');
  code.setAttribute('aria-describedby',hint.id);
  resend.type='button';
  resend.className='text-link';
  resend.id=code.id+'-resend';
  step.append(hint,resend);
  let busy=false,readyAt=0,timer;
  function render(){
    clearTimeout(timer);
    const seconds=Math.max(0,Math.ceil((readyAt-Date.now())/1000));
    change.disabled=busy;
    submit.disabled=busy||(step.hidden&&seconds>0);
    resend.disabled=busy||seconds>0;
    const wait=seconds<60?seconds+'s':Math.ceil(seconds/60)+' min';
    resend.textContent=seconds?'Resend code in '+wait:'Resend code';
    submit.textContent=step.hidden?(seconds?'Try again in '+wait:'Continue with email →'):'Verify and continue →';
    if(seconds)timer=setTimeout(render,1000);
  }
  function reset(){
    email.disabled=false;
    step.hidden=change.hidden=true;
    code.required=false;
    code.value=error.textContent='';
    readyAt=0;
    render();
  }
  async function send(verify){
    if(busy||(!verify&&Date.now()<readyAt))return;
    busy=true;
    error.textContent='';
    email.disabled=true;
    code.readOnly=true;
    render();
    try{
      const response=await fetch(verify?'/auth/verify':'/auth/start',{
        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(verify?{code:code.value.trim()}:{email:email.value.trim()})
      });
      const data=await response.json();
      if(!response.ok||!data.success){
        if(!verify&&response.status===429)readyAt=Date.now()+1000*(Number(response.headers.get('Retry-After'))||60);
        error.textContent=data.error?.message??'Please try again.';
        if(verify){code.focus();code.select();}
        return;
      }
      if(verify){
        reset();
        await onVerified();
        return;
      }
      hint.textContent=(step.hidden?'Check your inbox and spam folder.':'New code sent.')+' Enter the latest code in this tab within 10 minutes.';
      step.hidden=change.hidden=false;
      code.required=true;
      code.value='';
      readyAt=Date.now()+60000;
      code.focus();
    }catch{
      error.textContent='Could not confirm the request. Check your connection and try again.';
    }finally{
      email.disabled=!step.hidden;
      code.readOnly=false;
      busy=false;
      render();
    }
  }
  change.onclick=()=>{reset();email.focus();};
  resend.onclick=()=>send(false);
  form.onsubmit=event=>{event.preventDefault();return send(!step.hidden);};
}
