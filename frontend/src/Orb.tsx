import { useEffect, useRef, type RefObject } from "react";
import * as T from "three";
const fragment = `
varying vec3 v;
uniform float t,power;
void main(){
vec3 n=normalize(v);
float x=n.x,y=n.y,z=abs(n.z),r=length(n.xy);
float a=atan(y,x)+r*1.9+t*.23;
float fold=y+.25*sin(4.*x+t+.9*y)+.25*x+.17*sin(5.*y-t+x)*x+.26*z*sin(a)*r;
float f=fold*8.+2.*sin(3.*x-y+t*.5)+t*.65;
float k=.5+.5*cos(f);
vec3 blue=mix(vec3(.01,.34,1.),vec3(.21,.95,1.),pow(k,2.));
vec3 pink=mix(vec3(.47,.19,1.),vec3(1.,.68,.93),k);
vec3 col=mix(blue,pink,smoothstep(-.75,.8,x-y*.28+.56*sin(f*.55+t)));
col=mix(col,vec3(1.,.64,.85),pow(.5+.5*sin(f*.7+x*4.),5.)*.9);
col+=.32*pow(k,5.)+.6*pow(k,100.)+.18*pow(.5+.5*sin(2.*f+z*6.),12.);
col=mix(col,vec3(.9,.88,1.),.38*pow(z,4.));
float shine=abs(y-.47+.28*x-.26*sin(x*4.+t*.55));
col+=.65*exp(-shine*90.)+.24*exp(-shine*8.);
col+=pow(max(0.,dot(n,normalize(vec3(-.45,.68,.6)))),28.)*.78;
col+=.54*pow(1.-z,2.)+.53*exp(-abs(z-.24)*55.)+.28*exp(-abs(z-.39)*65.);
gl_FragColor=vec4(col,1.);
}`;
export function Orb({
  state,
  level,
}: {
  state: string;
  level: RefObject<number>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mode = useRef(state);
  useEffect(() => {
    mode.current = state;
  }, [state]);
  useEffect(() => {
    const el = host.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }
    renderer.setSize(600, 600, false);
    const scene = new T.Scene(),
      camera = new T.OrthographicCamera(-1.1, 1.1, 1.1, -1.1, 0.1, 10);
    camera.position.z = 3;
    const uniforms = { t: { value: 0 }, power: { value: 0 } };
    const material = new T.ShaderMaterial({
      uniforms,
      fragmentShader: fragment,
      vertexShader: `
varying vec3 v;
uniform float t,power;
void main(){
v=normal;
float wave=sin(position.x*6.+t)*cos(position.y*5.-t);
gl_Position=projectionMatrix*modelViewMatrix*vec4(position*(1.+wave*(.012+.05*power)),1.);
}`,
    });
    const geo = new T.SphereGeometry(1, 96, 80);
    scene.add(new T.Mesh(geo, material));
    const reduced = matchMedia("(prefers-reduced-motion:reduce)");
    let frame = 0,
      last = -100;
    function draw(now: number) {
      if (!reduced.matches) frame = requestAnimationFrame(draw);
      if (document.hidden || now - last < 32) return;
      const s = mode.current;
      const strength =
        s === "Speaking" ? 0.35 + 0.3 * Math.sin(now / 110) : level.current;
      el.parentElement!.style.setProperty("--volume", String(strength));
      if (reduced.matches && last >= 0) return;
      uniforms.power.value = strength;
      uniforms.t.value +=
        Math.min(60, now - last) *
        (s === "Muted" ? 0.00004 : s === "Thinking" ? 0.002 : 0.00042);
      last = now;
      renderer.render(scene, camera);
    }
    function restart() {
      cancelAnimationFrame(frame);
      last = -100;
      if (!document.hidden) draw(performance.now());
    }
    document.addEventListener("visibilitychange", restart);
    reduced.addEventListener("change", restart);
    restart();
    el.append(renderer.domElement);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", restart);
      reduced.removeEventListener("change", restart);
      geo.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return (
    <div className={"art " + state} aria-hidden="true">
      <svg viewBox="0 0 1200 320" preserveAspectRatio="none">
        <defs>
          <linearGradient id="wave">
            {[
              "#fff0",
              "#16acff",
              "#dd63ff",
              "#ff9ade",
              "#58ceff",
              "#ae65ff",
              "#318fff",
              "#fff0",
            ].map((stopColor, i) => (
              <stop key={i} offset={i / 7} stopColor={stopColor} />
            ))}
          </linearGradient>
        </defs>
        {Array.from({ length: 22 }, (_, i) => (
          <path
            key={i}
            stroke="url(#wave)"
            fill="none"
            strokeWidth=".85"
            opacity=".48"
            d={`M0 ${130 + i * 6} C155 ${-30 + i * 9} 190 ${250 - i * 5} 275 ${190 - i * 1.2} S350 ${50 + i * 9} 510 160 S740 ${64 + i * 8} 850 ${148 + i * 2} S970 ${260 - i * 7} 1050 ${145 + i * 3} S1180 ${105 + i * 3} 1220 160`}
          />
        ))}
      </svg>
      <div className="sphere" ref={host} />
    </div>
  );
}
