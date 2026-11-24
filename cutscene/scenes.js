// As três regiões do atlas estão em pixels da arte original de 1280 × 720.
function drawPlane(ctx, atlas, [row, width, height, left, top]) {
    ctx.drawImage(atlas, 0,row,width,height, left*.75,top*.75,width*.75,height*.75);
}

// Coordenadas de direção de arte em um palco de 960 × 540.
const film = (() => {
    const sin = Math.sin, cos = Math.cos, tau = Math.PI * 2;
    const clamp = n => Math.max(0, Math.min(1, n));
    const fract = n => n - Math.floor(n);
    const seed = n => fract(sin(n * 127.1 + 9.2) * 43758.5453);
    function line(c, pts, color, width = 1) {
        c.beginPath();
        pts.forEach(([x,y], i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
        c.strokeStyle = color; c.lineWidth = width; c.stroke();
    }
    function shape(c, pts, color) {
        c.beginPath(); pts.forEach(([x,y], i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
        c.closePath(); c.fillStyle = color; c.fill();
    }
    function oval(c,x,y,rx,ry,color) {
        c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); c.fillStyle=color; c.fill();
    }
    function glow(c,x,y,r,color) {
        const g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,color); g.addColorStop(1,'transparent');
        c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
    }
    function walker(c, cast, x, y, height, phase, outfit, direction) {
        const frame = Math.floor(phase) % 4;
        const scale = height/105;
        c.save();
        c.translate(x,y);
        c.scale(direction*scale,scale);
        oval(c,0,0,17,2.6,'rgba(54,38,38,.26)');
        c.drawImage(cast,frame*80,outfit*112,80,112,-40,-109,80,112);
        c.restore();
    }
    function wind(c,t,day) {
        c.save(); c.globalAlpha=day?.18:.10;
        for(let i=0;i<5;i++) {
            const x=fract(seed(i)+t*.008)*1300-180;
            c.save(); c.translate(x,38+seed(i+8)*95); c.scale(4,.42);
            glow(c,0,0,50,day?'#ffe9ac':'#a5bada'); c.restore();
        }
        c.restore();
    }
    function branches(c,t,day) {
        c.save(); c.translate(-6-t*.9,420+t*.8); c.rotate(-.31+.014*sin(t*1.5));
        for(let i=0;i<4;i++){
            const x=i*15,y=-i*55;
            line(c,[[0,65],[x,y],[x+22,y-48]],day?'#254332':'#111d35',5-i);
            for(let j=0;j<8;j++){
                const dx=x+j*2.8+2*sin(t*2+j),dy=y-j*5;
                oval(c,dx+(j%2?6:-5),dy,7,2.8,day?'#49683d':'#182c46');
            }
        }
        c.restore();
    }
    function valley(c,t,image,cast) {
        for(let i=0;i<12;i++) {
            const x=308+seed(i)*382,y=375+seed(30+i)*66;
            glow(c,x,y,2.5+sin(t*1.7+i), '#ffd28e');
        }
        for(let i=0;i<3;i++) walker(c,cast,380+i*22+t*2.5,362+i*.5,8,t*2+i,i%2,1);
        for(let i=0;i<2;i++){
            const x=156+i*41,y=161+i*12;
            line(c,[[x,y],[x,y-18]],'#383144',1.1);
            shape(c,[[x,y-18],[x+8,y-18+sin(t*3)],[x+17,y-16+2*sin(t*3+1)],[x+8,y-14],[x,y-12]],'#9d5358');
        }
        branches(c,t,false);
    }
    const vein=[[175,83],[271,117],[300,99],[361,140],[407,125],[465,163],[509,137],[551,157],[610,114],[654,121],[727,70],[790,78]];
    function crack(c,t,power) {
        const count=clamp((t-.8)/4.1)*(vein.length-1);
        if(count<=0||power<=0)return;
        c.save(); c.globalAlpha=clamp(power);
        const rim=[], floor=[], sparks=[];
        for(let i=0;i<count;i++){
            const [x,y]=vein[i],[xx,yy]=vein[i+1],f=clamp(count-i);
            for(let j=0;j<=5;j++){
                const u=Math.min(f,j/5), along=i+u;
                const envelope=Math.pow(Math.max(0,sin(Math.PI*along/(vein.length-1))),.7);
                const split=clamp((count-along)*1.7)*envelope;
                const px=x+(xx-x)*u, py=y+(yy-y)*u;
                const noise=sin(along*47)*2.2;
                const width=(9+5*sin(along*3.7)+3*sin(along*16+t*.7))*split;
                rim.push([px,py+noise-width]);
                floor.push([px,py+noise+width*(.75+.23*sin(along*12))]);
                if(j===2)sparks.push([px,py]);
                if(u===f)break;
            }
            if(i%2 && f>.7) {
                const sign=i%4===1?1:-1;
                line(c,[[x,y],[x+8,y+sign*22],[x-3,y+sign*33],[x+11,y+sign*(46+sin(t)*4)]],'#d6c2ff',1.6);
                line(c,[[x+8,y+sign*22],[x+20,y+sign*25],[x+25,y+sign*34]],'#a7b6ff',1);
            }
        }
        line(c,rim,'#9f62eb55',13);line(c,floor,'#7489fa66',11);
        shape(c,[...rim,...floor.slice().reverse()],'#251845');
        line(c,rim,'#bfa0ff',4);line(c,rim,'#f3e1ff',1.2);
        line(c,floor,'#839ffe',3);
        for(const [x,y] of sparks)oval(c,x,y,1.3,1,'#dddaff');
        c.restore();
    }
    function breach(c,t,image,cast) {
        const open=clamp((t-1.2)/3.4);
        glow(c,480,140,235,'rgba(131,71,255,'+open*.29+')');
        c.fillStyle='rgba(135,117,255,'+(open*(.045+.055*Math.max(0,cos(t*3))))+')';c.fillRect(0,320,960,220);
        for(let i=0;i<52;i++) {
            const fall=fract(t*.16+seed(i)),x=210+seed(i+10)*540+sin(fall*5+i)*13,y=100+fall*330;
            c.fillStyle='rgba(199,187,255,'+(open*(1-fall))+')';c.fillRect(x,y,1.6,3.6);
        }
        // A arcada de pedra liga as fachadas atrás da fonte. A cornija sobe à esquerda.
        const parapet = x => 469+(x-405)*.073;
        for(let i=0;i<5;i++){
            const travel=clamp((t-2.7-i*.16)/10);
            const x=468+i*15-travel*65;
            walker(c,cast,x,parapet(x)+1.2,13,travel*32+i,i%2,-1);
        }
        if(image){
            // A face da cornija cobre a parte inferior dos pés, inclusive durante o tremor.
            c.save();c.beginPath();
            c.moveTo(395,parapet(395));c.lineTo(542,parapet(542));
            c.lineTo(542,483);c.lineTo(395,483);c.closePath();c.clip();
            drawPlane(c,image,opening.scenes[1].planes[1]);c.restore();
        }
    }
    // Tronco e braço compartilham a mesma célula e o mesmo pivô de ombro no atlas.
    const shoulders = [[87,42],[86,43],[88,43]];
    const fingertips = [[143,21],[146,18],[147,23]];
    function mage(c,cast,x,y,height,t,i) {
        const scale=height/216;
        const lift=clamp((t-.65-i*.43)/2.8);
        const angle=.26*(1-lift*lift*(3-2*lift))+.022*sin(t*1.8+i);
        const [sx,sy]=shoulders[i], [tx,ty]=fingertips[i];
        c.save();
        c.translate(x,y);
        c.scale(scale,scale);
        oval(c,0,0,46,6,'rgba(38,31,48,.36)');
        c.translate(-68,-220);
        c.drawImage(cast,i*160,0,160,224,0,0,160,224);
        c.translate(sx,sy);
        c.rotate(angle);
        c.drawImage(cast,i*160,224,160,224,-sx,-sy,160,224);
        const dx=tx-sx, dy=ty-sy;
        glow(c,dx,dy,12+lift*8,'rgba(163,223,255,.76)');
        c.restore();
        return [x+(sx-68+dx*cos(angle)-dy*sin(angle))*scale,
                y+(sy-220+dx*sin(angle)+dy*cos(angle))*scale];
    }
    function resistance(c,t,image,cast) {
        const repel=clamp((t-6)/3);
        for(let i=0;i<6;i++){
            const head=900-t*16+repel*310+i*15, y=255+i*26;
            const pts=[[1000,y-25]];
            for(let j=8;j>=0;j--)pts.push([head+j*26,y+sin(t*2+i+j*.7)*(9+j)]);
            pts.push([1000,y+36]);shape(c,pts,'#21162f92');
        }
        const hands=[];
        for(let i=0;i<3;i++) hands.push(mage(c,cast,236+i*119,416-i*7,82-i*3,t,i));
        const pulse=clamp((t-3)/3);
        c.save();c.globalAlpha=pulse;c.translate(591,288);c.rotate(t*.35);
        for(let i=0;i<2;i++){
            c.beginPath();c.arc(0,0,40+i*8,0,tau);c.strokeStyle='#ace5ff';c.lineWidth=1.8;c.stroke();
        }
        for(let i=0;i<6;i++){
            const a=i*tau/6;line(c,[[40*cos(a),40*sin(a)],[40*cos(a+tau/3),40*sin(a+tau/3)]],'#acbefe',1);
        }
        c.restore();
        if(pulse) for(let j=0;j<3;j++){
            const [x,y]=hands[j], pts=[];
            for(let i=0;i<=25;i++){
                const f=i/25;
                pts.push([x+(591-x)*f,y+(288-y)*f+sin(i*.5-t*6+j)*5*sin(f*Math.PI)]);
            }
            line(c,pts,'rgba(156,215,255,'+pulse*.8+')',2);
        }
    }
    function flame(c,x,y,t,a) {
        if(a<=0)return;
        c.save();c.translate(x,y);c.scale(a,a);
        glow(c,0,-12,46,'#ffb84bbb');
        const bend=4*sin(t*5+x);
        c.beginPath();c.moveTo(-7,0);c.bezierCurveTo(-15,-11,0,-18,bend,-32);
        c.bezierCurveTo(bend+2,-17,15,-10,7,0);c.closePath();c.fillStyle='#ffae49';c.fill();
        oval(c,0,-5,4,8,'#fff3a4');
        for(let j=0;j<5;j++){const f=fract(t*.65+j*.21);oval(c,sin(f*5+j)*7,-8-f*40,1,1.5,'rgba(255,213,120,'+(1-f)+')')}
        c.restore();
    }
    function beacons(c,t) {
        for(let i=0;i<7;i++){
            const x=155+i*107,y=425-43*sin(i*Math.PI/6), age=t-1.4-i*1.35;
            shape(c,[[x-11,y+23],[x-7,y],[x+7,y],[x+12,y+23]],'#494451');
            shape(c,[[x-14,y-4],[x+14,y-4],[x+8,y+3],[x-8,y+3]],'#655057');
            flame(c,x,y-4,t+i,clamp(age*3));
            if(age>0&&age<1.8){c.beginPath();c.ellipse(x,y+18,2+age*86,2+age*18,0,0,tau);c.strokeStyle='rgba(255,219,149,'+(1-age/1.8)+')';c.stroke();}
        }
        glow(c,470,390,420,'rgba(255,189,106,'+clamp(t/12)*.2+')');
    }
    function ruins(c,t){
        for(let i=0;i<11;i++){
            const pts=[],n=Math.floor(clamp((t-i*.15)/7)*20);
            for(let j=0;j<=n;j++){
                const x=70+i*10+sin(j*.28+i)*14,y=100+i*7+j*5;
                pts.push([x,y]);if(j%3===1)oval(c,x+3,y,5,2.4,'#546d45');
            }
            line(c,pts,'#405938',1.4);
        }
        const a=t<6?1:Math.max(.13,1-(t-6)*.16+sin(t*12)*.17);
        flame(c,843,288,t,a);
    }
    function village(c,t,image,cast){

        for(let i=0;i<4;i++){
            const x=115+i*58+sin(t*.25)*8;
            shape(c,[[x,0],[x+16,0],[x+275,540],[x+167,540]],'#ffedb214');
        }
        for(let i=0;i<12;i++){
            const f=fract(t*.14+i/12);oval(c,718+f*24+sin(f*7+t*.5)*5,119-f*70,2+f*8,3+f*6,'rgba(207,199,183,'+((1-f)*.22)+')');
        }
        // A viela junto à ponte e a estrada de terra têm profundidades distintas.
        const distantX = 252 + t * 4;
        walker(c, cast, distantX, 354 + t * 1.65, 17 + t * .65, t * 2.8, 1, 1);

        // Projeção de um percurso que se afasta: altura e velocidade diminuem juntas.
        const depth = 1 / (1 + t * .064);
        const x = 585 - 515 * (1 - depth);
        const y = 484 - 172 * (1 - depth);
        walker(c, cast, x, y, 84 * depth, t * 3.2, 0, -1);
        branches(c,t,true);
    }
    function sky(c,index,t) {
        wind(c,t,index===5);
        if(index===1) crack(c,t,1);
        if(index===3) crack(c,8,clamp(1-(t-1)/10));
        if(index===5) {
        for(let i=0;i<7;i++){
            const x=105+t*19+i*19,y=120-i*5+sin(t+i)*3,w=sin(t*6+i)*4;
            line(c,[[x-5,y+w],[x,y],[x+5,y+w]],'#48424b',1.4);
        }
        }
        // Névoa baixa no vale, parcialmente escondida pelas construções do plano médio.
        c.save();c.globalAlpha=index===1?.06:.12;
        for(let i=0;i<3;i++){
            c.save();c.translate(160+i*320+t*(i+2),209+24*sin(i*3));
            c.scale(4,.26);glow(c,0,0,66,index===5?'#ffdda3':'#b7b9dc');c.restore();
        }
        c.restore();
    }
    const shots=[valley,breach,resistance,beacons,ruins,village];
    // Foco óptico e caixa narrativa (esquerda, topo, direita, base) no espaço da pintura.
    const frames = [
        {focus:[390,240], safe:[80,65,760,380]},    // castelo, ponte e guardas
        {focus:[475,220], safe:[142,56,817,484]},   // fissura, ramos e arcada
        {focus:[426,337], safe:[200,228,692,425]},  // três magos, mãos e selo
        {focus:[480,300], safe:[107,58,846,460]},   // fissura e sete braseiros
        {focus:[646,255], safe:[92,78,894,385]},    // arco e chama solitária
        {focus:[617,278], safe:[405,134,805,409]}    // vila, caminho e casa
    ];

    function translation(preferred, length, pixels, low, high) {
        // Prioriza a área segura. Quando há espaço, mantém também a borda da arte fora da tela.
        const a=Math.max(low,Math.min(0,pixels-length));
        const b=Math.min(high,Math.max(0,pixels-length));
        if(a<=b) return Math.max(a,Math.min(b,preferred));
        return Math.max(low,Math.min(high,preferred));
    }

    return function draw(c,canvas,index,t,image,inset,layers){
        const w=canvas.width,h=canvas.height;
        const [fx,fy]=frames[index].focus, [left,top,right,bottom]=frames[index].safe;
        const {l,r,u,d}=inset;
        const wide=w/h>=960/540;
        const fit=wide ? w/960 : Math.min(w/960,h/540);
        const shot=opening.scenes[index];
        const length=(opening.scenes[index+1]?.start??opening.duration)-shot.start;
        const phase=clamp(t/length);
        const travel=phase*phase*(3-2*phase);
        const zoom=index===5 ? 1+.40*travel : 1+Math.min(t,15)*.003;
        const s=Math.min(fit*zoom,(w-l-r)/(right-left),(h-u-d)/(bottom-top));
        const shake=index===1?Math.exp(-4*Math.abs(t-4.5))*4*s:0;
        // Partir do centro do panorama e levar a porta azul ao centro do quadro.
        const housePan = index===5 ? travel : 0;
        const x=translation((w-960*s)*fx/960 + housePan*w*(.5-fx/960)+sin(t*64)*shake,960*s,w,l-left*s,w-r-right*s);
        const y=translation((h-540*s)*fy/540 + housePan*h*(.5-fy/540)+cos(t*58)*shake,540*s,h,u-top*s,h-d-bottom*s);
        c.setTransform(1,0,0,1,0,0);
        c.fillStyle='#101520';c.fillRect(0,0,w,h);
        c.setTransform(s,0,0,s,x,y);

        const extend=wide && (x>.5 || x+960*s<w-.5 || y>.5 || y+540*s<h-.5);
        if(extend && layers?.atmosphere){
            // Fundo suave somente onde o aparelho ultrapassa a pintura.
            const back=Math.max(w/960,h/540);
            c.save();c.setTransform(back,0,0,back,(w-960*back)/2,(h-540*back)/2);
            c.drawImage(layers.atmosphere,0,0,960,540);c.restore();
        }
        const direction=[1,-1,1,-1,-1,1][index];
        const [far,middle,near]=shot.planes;

        // O horizonte deriva devagar. Terreno, pés e oclusões mantêm a mesma câmera.
        c.save();
        c.translate(fx+direction*(travel-.5)*15,fy+(travel-.5)*5);
        c.scale(1.032,1.032);c.translate(-fx,-fy);
        drawPlane(c,image,far);
        sky(c,index,t);c.restore();

        drawPlane(c,image,middle);
        c.save();c.beginPath();c.rect(0,0,960,540);c.clip();
        shots[index](c,t,image,layers?.cast);c.restore();

        // A borda próxima atravessa uma distância maior e pode encobrir a ação.
        c.save();
        const edgeX=index===5 ? 960 : 0;
        const edgeY=index===1 ? 0 : 540;
        c.translate(edgeX+direction*travel*7,edgeY+travel*3);
        const nearScale=1+.11*travel;
        c.scale(nearScale,nearScale);c.translate(-edgeX,-edgeY);
        drawPlane(c,image,near);
        c.restore();
        const fade=Math.max(clamp(1-t/.8),clamp(1-(length-t)/(index===5?1.2:.7)));
        c.setTransform(1,0,0,1,0,0);
        if(fade){c.fillStyle='rgba(8,10,21,'+fade+')';c.fillRect(0,0,w,h);}
    };
})();
