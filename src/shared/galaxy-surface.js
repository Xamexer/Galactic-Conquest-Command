// One small GPU pass, capped at 30 fps. Static art is only a fallback.
export function galaxySurface(canvas,{fogOnly=false,preferences=()=>({warp:75,density:40,detail:100,speed:80}),planets=()=>[]}={}){
  // Chromium's compositor may reuse this layer between our capped GPU frames.
  // Keep a complete premultiplied frame: transparent pixels must have zero RGB.
  const gl=canvas?.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,preserveDrawingBuffer:true});
  if(!gl){if(canvas)canvas.dataset.renderer='fallback';return null;}
  const vertex='attribute vec2 p;varying vec2 uv;void main(){uv=(p+1.0)*.5;gl_Position=vec4(p,0.,1.);}';
  const fragment=`
precision highp float;
varying vec2 uv;uniform sampler2D image;uniform float time;uniform float imageAspect;uniform float fogOnly;
uniform vec4 settings;uniform vec3 planets[26];uniform int planetCount;
vec2 gradient(vec2 p){vec3 h=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));h+=dot(h,h.yxz+33.33);vec2 g=fract((h.xx+h.yz)*h.zy)*2.-1.;return g*inversesqrt(max(dot(g,g),.001));}
float perlin(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(dot(gradient(i),f),dot(gradient(i+vec2(1,0)),f-vec2(1,0)),u.x),
 mix(dot(gradient(i+vec2(0,1)),f-vec2(0,1)),dot(gradient(i+1.),f-1.),u.x),u.y);}
float cloud(vec2 p){return .52*perlin(p)+.27*perlin(p*2.03+7.)+.14*perlin(p*4.01+19.)+.07*perlin(p*8.03+31.);}
void main(){
 vec2 q=vec2(uv.x,1.-uv.y),p=q*vec2(4.5,3.1);
 vec2 drift=vec2(time*.075,time*.057)*settings.w;
 if(fogOnly>.5){
  vec2 fine=q*vec2(9.,6.2)*settings.z;float n1=cloud(fine+drift),n2=cloud(fine+vec2(16.,8.)-drift);
  float radial=length((q-.5)*vec2(1.88,1.8));float density=smoothstep(.025,.28,abs(n1-n2))*settings.y*.55*(1.-smoothstep(.32,1.,radial));
  // Planet centres use the same animated logical coordinates as their sprites.
  // Clear their upper hemisphere; fade the protection through the equator.
  for(int i=0;i<26;i++){if(i>=planetCount)break;vec3 planet=planets[i];vec2 d=(q-planet.xy)*vec2(1600.,1000.)/planet.z;
   float disc=1.-smoothstep(.86,1.12,length(d));float upper=1.-smoothstep(-.25,.55,d.y);density*=1.-disc*upper;}
  gl_FragColor=vec4(vec3(.46,.47,.49)*density,density);return;
 }
 float a=cloud(p+drift),b=cloud(p+vec2(16.,8.)-drift);
 vec2 warp=(vec2(a,b)*.028+vec2(sin(time*.021),cos(time*.017))*.0014)*settings.x;
 vec2 fit=vec2(min(1.,imageAspect/1.6),min(1.,1.6/imageAspect));
 vec2 sampleUV=(q+warp-.5)/fit+.5;
 float imageEdge=smoothstep(0.,.03,min(min(sampleUV.x,1.-sampleUV.x),min(sampleUV.y,1.-sampleUV.y)));
 vec3 art=texture2D(image,clamp(sampleUV,0.,1.)).rgb;
 vec2 texel=vec2(.0013,.00195);vec3 around=(texture2D(image,sampleUV+vec2(texel.x,0.)).rgb+texture2D(image,sampleUV-vec2(texel.x,0.)).rgb+texture2D(image,sampleUV+vec2(0.,texel.y)).rgb+texture2D(image,sampleUV-vec2(0.,texel.y)).rgb)*.25;
 float light=dot(art,vec3(.3,.59,.11)),neighbour=dot(around,vec3(.3,.59,.11));
 float starMask=smoothstep(.10,.32,light-neighbour)*smoothstep(.60,.95,light);
 float phase=fract(sin(dot(floor(sampleUV*vec2(1536.,1024.)),vec2(12.99,78.23)))*43758.5);
 art*=1.-starMask*(.25+.55*(.5+.5*sin(time*(.7+phase)+phase*40.)));
 float patch=smoothstep(.02,.30,abs(a-b));
 float radius=length((q-.5)*vec2(1.88,1.8));
 float edge=1.-smoothstep(.67,1.,radius);
 float fog=patch*.42*(1.-smoothstep(.30,.86,radius));
 vec3 color=art*1.08;
 float alpha=edge*imageEdge;gl_FragColor=vec4(color*alpha,alpha);
}`;
  const shaders=[];
  function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));shaders.push(s);return s;}
  let program,texture,buffer,ready=false,disposed=false,presented=false;
  const readyClass=fogOnly?'fog-ready':'surface-ready';
  const lose=()=>{ready=false;canvas.dataset.renderer='fallback';canvas.closest('.galaxy-board')?.classList.remove(readyClass);};
  canvas.addEventListener('webglcontextlost',lose);
  try{
    program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,vertex));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Galaxy shader link failed');
    gl.useProgram(program);buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1f(gl.getUniformLocation(program,'fogOnly'),fogOnly?1:0);
    if(fogOnly){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,0]));ready=true;}
    const img=new Image();img.onload=()=>{if(disposed)return;gl.useProgram(program);gl.uniform1f(gl.getUniformLocation(program,'imageAspect'),img.naturalWidth/img.naturalHeight);gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);ready=true;};img.onerror=lose;if(!fogOnly)img.src='assets/artwork/atlases/galaxy-v4.png';
    const timeLoc=gl.getUniformLocation(program,'time'),settingsLoc=gl.getUniformLocation(program,'settings'),planetsLoc=gl.getUniformLocation(program,'planets[0]'),countLoc=gl.getUniformLocation(program,'planetCount'),planetData=new Float32Array(26*3);
    return {render(time){if(!ready||disposed||gl.isContextLost())return;gl.useProgram(program);gl.viewport(0,0,canvas.width,canvas.height);gl.disable(gl.BLEND);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(timeLoc,time/1000);const prefs=preferences();gl.uniform4f(settingsLoc,prefs.warp/100,prefs.density/100,prefs.detail/100,prefs.speed/100);if(fogOnly){const nodes=planets().slice(0,26);nodes.forEach((p,i)=>planetData.set([p.x/100,p.y/100,p.radius],i*3));gl.uniform1i(countLoc,nodes.length);gl.uniform3fv(planetsLoc,planetData);}gl.drawArrays(gl.TRIANGLES,0,6);if(!presented){presented=true;canvas.dataset.renderer='ready';canvas.closest('.galaxy-board')?.classList.add(readyClass);}},dispose(){disposed=true;canvas.removeEventListener('webglcontextlost',lose);gl.deleteTexture(texture);gl.deleteBuffer(buffer);gl.deleteProgram(program);shaders.forEach(s=>gl.deleteShader(s));gl.getExtension('WEBGL_lose_context')?.loseContext();}};
  }catch{canvas.removeEventListener('webglcontextlost',lose);lose();gl.getExtension('WEBGL_lose_context')?.loseContext();return null;}
}
