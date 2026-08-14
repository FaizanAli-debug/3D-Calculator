// ---------- Animated background: drifting glow particles + connecting lines ----------
(function(){
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d');
  let w, h, particles = [];
  const COUNT = 55;
  const MAX_DIST = 140;

  function resize(){
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  function rand(min, max){ return Math.random() * (max - min) + min; }

  function makeParticle(){
    return {
      x: rand(0, w),
      y: rand(0, h),
      vx: rand(-0.15, 0.15),
      vy: rand(-0.15, 0.15),
      r: rand(0.6, 2.2),
      glow: Math.random() < 0.12
    };
  }

  for(let i = 0; i < COUNT; i++) particles.push(makeParticle());

  function step(){
    ctx.clearRect(0, 0, w, h);

    // soft vignette base
    const grad = ctx.createRadialGradient(w/2, h*0.15, 0, w/2, h*0.15, Math.max(w,h)*0.75);
    grad.addColorStop(0, 'rgba(30,28,18,0.55)');
    grad.addColorStop(1, 'rgba(5,5,6,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // update + draw particles
    particles.forEach(p => {
      p.x += p.vx;
      p.y += p.vy;
      if(p.x < -10) p.x = w + 10;
      if(p.x > w + 10) p.x = -10;
      if(p.y < -10) p.y = h + 10;
      if(p.y > h + 10) p.y = -10;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      if(p.glow){
        ctx.fillStyle = 'rgba(255,214,10,0.85)';
        ctx.shadowColor = 'rgba(255,214,10,0.9)';
        ctx.shadowBlur = 8;
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.shadowBlur = 0;
      }
      ctx.fill();
    });
    ctx.shadowBlur = 0;

    // connecting lines between nearby particles
    for(let i = 0; i < particles.length; i++){
      for(let j = i + 1; j < particles.length; j++){
        const a = particles[i], b = particles[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if(dist < MAX_DIST){
          const alpha = (1 - dist / MAX_DIST) * 0.12;
          ctx.strokeStyle = `rgba(255,214,10,${alpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(step);
  }
  step();
})();

(function(){
  const exprEl = document.getElementById('expr');
  const resultEl = document.getElementById('result');
  const calc = document.getElementById('calc');

  let expr = '';        // raw expression string built from tokens
  let justEvaluated = false;

  // ---------- Tokenizer + evaluator (no eval()) ----------
  // Supported tokens: numbers, + - * / %, parentheses, unary functions sin/cos/tan/log/sqrt/sq
  // sq(x) => x^2 handled as postfix, pow handled via ^ operator inserted as "^"

  function tokenize(str){
    const tokens = [];
    let i = 0;
    while(i < str.length){
      const c = str[i];
      if(/\s/.test(c)){ i++; continue; }
      if(/[0-9.]/.test(c)){
        let num = c; i++;
        while(i < str.length && /[0-9.]/.test(str[i])){ num += str[i]; i++; }
        tokens.push({type:'num', value: parseFloat(num)});
        continue;
      }
      if('+-*/%^()'.includes(c)){
        tokens.push({type:'op', value:c});
        i++;
        continue;
      }
      // function names
      const rest = str.slice(i);
      const fnMatch = rest.match(/^(sin|cos|tan|log|sqrt)/);
      if(fnMatch){
        tokens.push({type:'fn', value: fnMatch[0]});
        i += fnMatch[0].length;
        continue;
      }
      throw new Error('Invalid Expression');
    }
    return tokens;
  }

  // Shunting-yard to RPN
  function toRPN(tokens){
    const out = [];
    const stack = [];
    const prec = {'+':1,'-':1,'*':2,'/':2,'%':2,'^':3};
    const rightAssoc = {'^':true};

    tokens.forEach((tok, idx) => {
      if(tok.type === 'num'){
        out.push(tok);
      } else if(tok.type === 'fn'){
        stack.push(tok);
      } else if(tok.value === '('){
        stack.push(tok);
      } else if(tok.value === ')'){
        while(stack.length && stack[stack.length-1].value !== '('){
          out.push(stack.pop());
        }
        if(!stack.length) throw new Error('Invalid Expression');
        stack.pop(); // remove '('
        if(stack.length && stack[stack.length-1].type === 'fn'){
          out.push(stack.pop());
        }
      } else {
        // operator, handle unary minus
        let opVal = tok.value;
        const prevTok = tokens[idx-1];
        const isUnary = (opVal === '-') && (!prevTok || (prevTok.type==='op' && prevTok.value !== ')') );
        if(isUnary){
          out.push({type:'num', value:0});
          opVal = '-'; // will subtract from 0, treat normally as binary now
        }
        while(stack.length){
          const top = stack[stack.length-1];
          if(top.type === 'op' && top.value !== '(' &&
             ((prec[top.value] > prec[opVal]) ||
              (prec[top.value] === prec[opVal] && !rightAssoc[opVal]))){
            out.push(stack.pop());
          } else break;
        }
        stack.push({type:'op', value:opVal});
      }
    });
    while(stack.length){
      const t = stack.pop();
      if(t.value === '(' ) throw new Error('Invalid Expression');
      out.push(t);
    }
    return out;
  }

  function evalRPN(rpn){
    const stack = [];
    rpn.forEach(tok => {
      if(tok.type === 'num'){
        stack.push(tok.value);
      } else if(tok.type === 'fn'){
        const x = stack.pop();
        if(x === undefined) throw new Error('Invalid Expression');
        let v;
        const rad = x * Math.PI / 180;
        switch(tok.value){
          case 'sin': v = Math.sin(rad); break;
          case 'cos': v = Math.cos(rad); break;
          case 'tan': v = Math.tan(rad); break;
          case 'log':
            if(x <= 0) throw new Error('Error');
            v = Math.log10(x); break;
          case 'sqrt':
            if(x < 0) throw new Error('Error');
            v = Math.sqrt(x); break;
          default: throw new Error('Invalid Expression');
        }
        stack.push(v);
      } else {
        const b = stack.pop();
        const a = stack.pop();
        if(a === undefined || b === undefined) throw new Error('Invalid Expression');
        let v;
        switch(tok.value){
          case '+': v = a + b; break;
          case '-': v = a - b; break;
          case '*': v = a * b; break;
          case '/':
            if(b === 0) throw new Error('Error');
            v = a / b; break;
          case '%':
            if(b === 0) throw new Error('Error');
            v = a % b; break;
          case '^': v = Math.pow(a, b); break;
          default: throw new Error('Invalid Expression');
        }
        stack.push(v);
      }
    });
    if(stack.length !== 1) throw new Error('Invalid Expression');
    return stack[0];
  }

  function evaluate(str){
    if(!str.trim()) throw new Error('Invalid Expression');
    const tokens = tokenize(str);
    const rpn = toRPN(tokens);
    const val = evalRPN(rpn);
    if(!isFinite(val)) throw new Error('Error');
    return val;
  }

  function formatNumber(n){
    if(Object.is(n, -0)) n = 0;
    const rounded = Math.round(n * 1e10) / 1e10;
    return rounded.toString();
  }

  // ---------- Display rendering ----------
  const displayMap = {'*':'×','/':'÷','-':'−'};
  function formatDisplay(str){
    let shown = str.replace(/[*/\-]/g, m => displayMap[m]);
    shown = shown.replace(/sin/g,'sin ').replace(/cos/g,'cos ').replace(/tan/g,'tan ')
                 .replace(/log/g,'log ').replace(/sqrt/g,'√');
    return shown;
  }

  function renderTyping(){
    // Show what the user is typing in the big display, no calculation yet
    resultEl.classList.remove('error');
    resultEl.textContent = expr ? formatDisplay(expr) : '0';
  }

  function renderResult(text, isError){
    resultEl.textContent = text;
    resultEl.classList.toggle('error', !!isError);
  }

  // ---------- Input handling ----------
  function appendToken(tok){
    if(justEvaluated){
      // start fresh unless it's an operator continuing the result
      if(/^[0-9.]$/.test(tok)){
        expr = '';
      }
      justEvaluated = false;
      exprEl.textContent = '\u00A0';
    }
    expr += tok;
    renderTyping();
  }

  function appendFn(name){
    if(justEvaluated){ expr = ''; justEvaluated = false; exprEl.textContent = '\u00A0'; }
    expr += name + '(';
    renderTyping();
  }

  function handleSquare(){
    if(justEvaluated){ expr = ''; justEvaluated = false; exprEl.textContent = '\u00A0'; }
    expr += '^2';
    renderTyping();
  }

  function handlePow(){
    if(justEvaluated){ expr = ''; justEvaluated = false; exprEl.textContent = '\u00A0'; }
    expr += '^';
    renderTyping();
  }

  function backspace(){
    if(justEvaluated){
      clearAll();
      return;
    }
    expr = expr.slice(0, -1);
    renderTyping();
  }

  function clearAll(){
    expr = '';
    justEvaluated = false;
    exprEl.textContent = '\u00A0';
    resultEl.classList.remove('error');
    resultEl.textContent = '0';
  }

  function doEquals(){
    // auto-close parens
    const opens = (expr.match(/\(/g)||[]).length;
    const closes = (expr.match(/\)/g)||[]).length;
    let toEval = expr + ')'.repeat(Math.max(0, opens - closes));
    try{
      const val = evaluate(toEval);
      const resultStr = formatNumber(val);
      exprEl.textContent = (toEval.replace(/[*/\-]/g, m => displayMap[m])
        .replace(/sin/g,'sin ').replace(/cos/g,'cos ').replace(/tan/g,'tan ')
        .replace(/log/g,'log ').replace(/sqrt/g,'√')) + ' =';
      renderResult(resultStr, false);
      expr = resultStr;
      justEvaluated = true;
      resultEl.style.transform = 'scale(1.04)';
      requestAnimationFrame(()=>{ resultEl.style.transform = 'scale(1)'; });
    }catch(e){
      renderResult(e.message || 'Error', true);
      justEvaluated = true;
      expr = '';
    }
  }

  clearAll();

  // ---------- Button wiring ----------
  const buttons = calc.querySelectorAll('button');

  function pressVisual(btn){
    btn.classList.add('pressed');
    setTimeout(()=> btn.classList.remove('pressed'), 110);
  }

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      if(window.__rotorDragMoved) return; // a rotate-drag just happened, ignore this click
      pressVisual(btn);
      handleButton(btn);
    });
  });

  function handleButton(btn){
    const token = btn.dataset.token;
    const fn = btn.dataset.fn;
    const action = btn.dataset.action;

    if(token !== undefined){
      appendToken(token);
      return;
    }
    if(fn !== undefined){
      if(fn === 'sq') handleSquare();
      else if(fn === 'pow') handlePow();
      else appendFn(fn);
      return;
    }
    if(action === 'ac') clearAll();
    else if(action === 'back') backspace();
    else if(action === 'equals') doEquals();
  }

  // ---------- Keyboard support ----------
  const keyToButtonSelector = (e) => {
    const k = e.key;
    if(/^[0-9]$/.test(k)) return `[data-token="${k}"]`;
    if(k === '.') return `[data-token="."]`;
    if(k === '+') return `[data-token="+"]`;
    if(k === '-') return `[data-token="-"]`;
    if(k === '*') return `[data-token="*"]`;
    if(k === '/') return `[data-token="/"]`;
    if(k === '%') return `[data-token="%"]`;
    if(k === 'Enter' || k === '=') return `[data-action="equals"]`;
    if(k === 'Backspace') return `[data-action="back"]`;
    if(k === 'Escape') return `[data-action="ac"]`;
    return null;
  };

  window.addEventListener('keydown', (e) => {
    const sel = keyToButtonSelector(e);
    if(!sel) return;
    const btn = calc.querySelector(sel);
    if(!btn) return;
    e.preventDefault();
    pressVisual(btn);
    handleButton(btn);
  });

  // ---------- True 3D rotation: drag anywhere to spin the calculator ----------
  (function initRotor(){
    const stage = document.getElementById('stage');
    const rotor = document.getElementById('rotor');
    const hint = document.getElementById('hint');
    const front = rotor.querySelector('.face-front');

    let rotX = 0, rotY = 0;      // current angles
    let velX = 0, velY = 0;      // inertia velocity (deg/frame)
    let dragging = false;
    let startX = 0, startY = 0, lastX = 0, lastY = 0;
    let moved = false;
    let hintHidden = false;
    let inertiaRAF = null;

    const SENS = 0.4;
    const DRAG_THRESHOLD = 5;

    function sizeRotor(){
      const w = front.offsetWidth;
      const h = front.offsetHeight;
      rotor.style.setProperty('--w', w + 'px');
      rotor.style.setProperty('--h', h + 'px');
      rotor.style.height = h + 'px';
    }
    sizeRotor();
    window.addEventListener('resize', sizeRotor);

    function applyTransform(){
      rotor.style.transform = `rotateX(${rotX}deg) rotateY(${rotY}deg)`;
    }
    applyTransform();

    function stopInertia(){
      if(inertiaRAF){ cancelAnimationFrame(inertiaRAF); inertiaRAF = null; }
    }

    function runInertia(){
      stopInertia();
      function frame(){
        velX *= 0.95;
        velY *= 0.95;
        rotX += velX;
        rotY += velY;
        applyTransform();
        if(Math.abs(velX) > 0.01 || Math.abs(velY) > 0.01){
          inertiaRAF = requestAnimationFrame(frame);
        } else {
          inertiaRAF = null;
        }
      }
      inertiaRAF = requestAnimationFrame(frame);
    }

    function hideHint(){
      if(hintHidden) return;
      hintHidden = true;
      hint.classList.add('hidden');
    }

    function onPointerDown(e){
      dragging = true;
      moved = false;
      window.__rotorDragMoved = false;
      stopInertia();
      startX = lastX = e.clientX;
      startY = lastY = e.clientY;
      rotor.classList.add('dragging');
      rotor.setPointerCapture && rotor.setPointerCapture(e.pointerId);
    }

    function onPointerMove(e){
      if(!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      const totalMove = Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY);
      if(totalMove > DRAG_THRESHOLD && !moved){
        moved = true;
        window.__rotorDragMoved = true;
        hideHint();
      }
      if(!moved) return;

      rotY += dx * SENS;
      rotX -= dy * SENS;
      velX = -dy * SENS;
      velY = dx * SENS;
      applyTransform();
    }

    function onPointerUp(e){
      if(!dragging) return;
      dragging = false;
      rotor.classList.remove('dragging');
      if(moved){
        runInertia();
        // clear the click-suppression flag shortly after, once the synthetic click (if any) has passed
        setTimeout(()=>{ window.__rotorDragMoved = false; }, 50);
      } else {
        window.__rotorDragMoved = false;
      }
    }

    stage.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    // gentle idle showcase spin the very first time, so users notice it's 3D
    let idleSpins = 0;
    function idleShowcase(){
      if(dragging || moved) return;
      rotY += 0.25;
      applyTransform();
      idleSpins++;
      if(idleSpins < 90){
        requestAnimationFrame(idleShowcase);
      }
    }
    setTimeout(()=>{ if(!moved) requestAnimationFrame(idleShowcase); }, 1200);
  })();

})();
