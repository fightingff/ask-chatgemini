// A full-screen procedural lens. Each ray intersects the near disk, the
// wrapped far side, and a thinner secondary image behind the photon ring.
// The bending is art-directed for legibility, not a numerical relativity model.
function createHorizonGL(canvas) {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    depth: false,
    alpha: false,
    stencil: false,
    powerPreference: "high-performance",
  });
  if (!gl) return null;
  const vertex = `
attribute vec2 pos;
void main(){ gl_Position=vec4(pos,0.,1.); }
`;
  const fragment = `
precision highp float;
uniform sampler2D grain;
uniform vec2 size;
uniform float time, tilt, yaw, zoom, side, charge, blast, transfer;
const float pi=3.14159265;
const vec3 aqua=vec3(.025,.65,1.12), iris=vec3(.60,.15,1.16);
const vec3 amber=vec3(1.,.35,.057);

float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
mat2 rotate(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float noise(vec2 uv){return texture2D(grain,uv*.00390625).r;}
float fbm(vec2 uv) {
  mat2 twist=mat2(1.6,1.2,-1.2,1.6);
  float f=.5*noise(uv); uv=twist*uv;
  f+=.26*noise(uv); uv=twist*uv;
  f+=.14*noise(uv); uv=twist*uv;
  f+=.07*noise(uv); uv=twist*uv;
  return f+.03*noise(uv);
}
vec3 stardust(vec2 uv,float scale,float n) {
  uv=uv*scale+float(n)*25.;
  vec2 tile=floor(uv);
  vec3 a=texture2D(grain,(tile+.5)/256.).rgb;
  vec2 d=fract(uv)-.5+(a.gb-.5)*.7;
  float power=pow(a.r,22.);
  float spark=power*.0012/(dot(d,d)+.0009);
  return min(1.,spark)*(vec3(.6,.72,1.)+vec3(.5,.35,-.1)*a.b);
}
vec3 background(vec2 q,float b) {
  vec2 sky=q*(1.-.87/(b*b)) + vec2(yaw*.32,tilt*.23);
  vec3 c=stardust(sky,8.,-.55)+.65*stardust(sky,17.,.24)+.36*stardust(sky,30.,.7);
  vec2 mist=rotate(.21)*sky*vec2(.82,1.1)+vec2(.0,time*.009);
  float a=fbm(mist*1.1+vec2(10.,11.));
  float cloud=fbm(mist*2.1+4.*a);
  float lane=exp(-.64*abs(mist.y-.7*sin(mist.x+cloud*2.)));
  vec3 hue=mix(aqua,iris,smoothstep(-1.9,1.9,q.x));
  c+=hue*(.011+.14*pow(a*cloud*3.,2.1)*lane);
  c+=vec3(.006,.009,.023);
  return c;
}
vec3 disk(vec2 dir,float r) {
  float u=log(max(.1,r));
  float omega=time*(.15+.24*charge);
  vec2 flow=rotate(yaw-.5*omega/max(r,1.)+log(r+1.)*.35)*dir;
  float thread=noise(flow*2.4+u*19.);
  float x=u+.015*(thread-.5)+.009*(noise(flow*7.+r*6.)-.5);
  float t=noise(vec2(17.*x,time*.016));
  float bands=noise(vec2(66.*x,58.3))*.58+noise(vec2(165.*x,9.2))*.42;
  float fil=fbm(vec2(13.,130.)+flow*4.5+x*vec2(16.,35.));
  float stripe=pow(bands*.74+.26*t,2.)*4.;
  float gas=.11+stripe*pow(.25+fil*1.23,3.);
  gas+=.48*pow(noise(flow*17.+vec2(260.*x,12.)),3.);
  float gate=smoothstep(1.10,1.35,r)*(1.-smoothstep(5.5,10.,r));
  float heat=1.44*pow(1.85/max(r,1.),1.7)*gas*gate;
  heat*=.95-.28*dir.x+.2*dir.x*side;
  float cold=smoothstep(1.5,4.8,r+.4*(t-.55));
  vec3 edge=mix(aqua,iris,smoothstep(-.25,.25,dir.x));
  vec3 tint=mix(vec3(1.,.37,.065),edge,cold);
  tint+=vec3(.18,.25,.34)*sat(.24*heat);
  return heat*tint*(1.+.35*charge+blast*.8);
}
void main() {
  float radius=min(size.x*.185,size.y*.166)*zoom;
  vec2 p=(gl_FragCoord.xy-size*vec2(.5,.55))/radius;
  float roll=.10+yaw*.53+blast*.035;
  p=rotate(roll)*p;
  float b=max(.0001,length(p));
  vec2 dir=p/b;

  float elevation=clamp(.148+.115*tilt+.56*sq(max(tilt,0.)),.052,.86);
  float s=elevation/sqrt(sq(elevation*dir.x)+sq(dir.y));
  vec2 radial=vec2(dir.x,dir.y/elevation)*s;
  float back=max(0.,radial.y);
  float lens=back*back*(.88+.13*back);
  float r=(b-lens)/s;
  float t=time;
  vec3 c=vec3(.0009,.0015,.004);
  if(b>1.) c=background(p,b);
  vec3 chroma=mix(aqua,iris,smoothstep(-1.25,1.25,p.x));
  if(b>1.) {
    c+=amber*(.015+.15*exp(-3.*(b-1.)))/b;
    if (p.y<0.) {
      float r2=1.12+(b-1.005)/(.52*s);
      if (r2<10.) c+=.66*smoothstep(.0,.52,-radial.y)*disk(-radial,r2);
    }
  }
  float d=abs(b-1.);
  float width=max(1.3/radius,.006);
  c+=vec3(1.,.61,.29)*(.014/(d+.005)+2.2*exp(-d/width))*smoothstep(.68,1.,b);
  c+=amber*(.011/(abs(b-1.047)+.008)+.1*exp(-3.2*d))*smoothstep(.75,1.02,b);
  c+=vec3(.95,.58,.28)*exp(-abs(b-.979)*280.)*.39;
  if (r>1.1 && r<10.) {
    vec3 f=disk(radial,r);
    if(p.y<0.) c*=1.-.87*smoothstep(.0,.57,-radial.y)*smoothstep(1.1,1.4,r)*(1.-smoothstep(2.,4.,r));
    c+=f;
  }
  // Light scattered across the disk, plus a narrow line at the approaching rim.
  float v=abs(p.y+.225);
  float w=exp(-1.1*abs(p.x));
  c+=mix(chroma,amber,w)*(.013/(v+.023)+.19*exp(-v*4.))*(.5+w);
  c+=chroma*.09*exp(-.25*abs(p.x))*exp(-1.6*abs(p.y));
  c+=vec3(1.,.69,.41)*pow(.013/(abs(p.y+.182)+.013),1.25)*exp(-.63*abs(p.x));
  c*=.14+.86*max(smoothstep(.54,.99,b),smoothstep(.86,1.37,r));
  if (transfer>=0.) {
    float u=transfer*2.-1.;
    vec2 packet=p-vec2(u*side*-4.95,-.18-.16*sin(transfer*pi));
    float gate=sin(transfer*pi);
    c+=mix(aqua,iris,step(0.,side))*gate*(.042/(.003+dot(packet,packet))+.03/(.012+abs(packet.y)+.12*abs(packet.x)));
  }
  c+=mix(vec3(.52,.78,1.),amber,.42)*charge*charge*(.032/(d+.013)+.24*pow(max(.0,1.-b),2.));
  if(blast>0. || charge>0.){
    float shock=abs(b-1.-5.8*(1.-blast));
    float line=noise(vec2(dir.x*157.,dir.y*157.));
    float tail=noise(vec2(3.5*b+t*1.7,dir.x*12.));
    c+=mix(chroma,vec3(1.,.87,.8),.41)*(.023*blast/(shock+.019)+pow(line,8.)*tail*(1.8*blast+.51*charge)*smoothstep(.9,2.5,b));
    c+=vec3(1.,.84,.64)*blast*blast*(.32+.74*exp(-1.1*b));
  }
  c=1.-exp(-1.08*c);
  c=pow(max(c,vec3(.0)),vec3(.79));
  c+=.021*(noise(gl_FragCoord.xy)-.5);
  gl_FragColor=vec4(c,1.);
}`;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(program, "pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  const bytes = new Uint8Array(256 * 256 * 4);
  let seed = 423;
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const dims = gl.getUniformLocation(program, "size");
  const values = ["time", "tilt", "yaw", "zoom", "side", "charge", "blast", "transfer"].map((name) => [
    name,
    gl.getUniformLocation(program, name),
  ]);
  return {
    draw(frame) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(dims, canvas.width, canvas.height);
      for (const [key, loc] of values) gl.uniform1f(loc, frame[key]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
    },
  };
}
