import * as T from "three";
// One pass for edge filtering, highlight diffusion and colour. Bypassed on low tiers.
export class Finish {
  private target?: T.WebGLRenderTarget;
  private scene = new T.Scene();
  private camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private shader = new T.ShaderMaterial({
    uniforms: {
      image: { value: null },
      pixel: { value: new T.Vector2() },
      filterEdges: { value: true },
      grade: { value: true },
    },
    depthTest: false,
    depthWrite: false,
    vertexShader:
      "varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    fragmentShader: `
  uniform sampler2D image; uniform vec2 pixel;uniform bool filterEdges,grade;
  varying vec2 vUv;
  vec3 tap(vec2 off){return texture2D(image,vUv+off*pixel).rgb;}
  float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
  void main(){
    vec3 c=tap(vec2(0.0));
    if(filterEdges){
     vec3 n=tap(vec2(0,1)),s=tap(vec2(0,-1)),e=tap(vec2(1,0)),w=tap(vec2(-1,0));
     float h=abs(lum(e)-lum(w)),v=abs(lum(n)-lum(s));
     float edge=smoothstep(.065,.38,max(h,v));
     vec3 blur=(n+s+e+w)*.25;
     c=mix(c,blur,.48*edge);
    }
    if(grade){
      vec3 glow=vec3(0.);
      for(int i=0;i<8;i++){
       float a=float(i)*.785398;
       glow+=max(tap(vec2(cos(a),sin(a))*(4.+mod(float(i),2.)*4.))-vec3(.78),vec3(0.));
      }
      c+=min(vec3(.13),glow*.044);
      c=mix(vec3(lum(c)),c,1.045);
      c+=vec3(.006,.012,.022)*(1.-smoothstep(.0,.45,lum(c)));
      c*=1.-.23*dot(vUv-.5,vUv-.5);
    }
    gl_FragColor=vec4(c,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  });
  constructor() {
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), this.shader));
  }
  begin(r: T.WebGLRenderer, w: number, h: number, aa: boolean, post: boolean) {
    if (!aa && !post) {
      this.release();
      return;
    }
    if (!this.target) {
      const hdr =
        r.extensions.has("EXT_color_buffer_float") &&
        r.extensions.has("OES_texture_float_linear");
      this.target = new T.WebGLRenderTarget(w, h, {
        type: hdr ? T.HalfFloatType : T.UnsignedByteType,
      });
    }
    this.target.setSize(w, h);
    const u = this.shader.uniforms;
    u.image.value = this.target.texture;
    u.pixel.value.set(1 / w, 1 / h);
    u.filterEdges.value = aa;
    u.grade.value = post;
    r.setRenderTarget(this.target);
    r.clear();
  }
  end(r: T.WebGLRenderer) {
    if (!this.target) return;
    r.setRenderTarget(null);
    r.render(this.scene, this.camera);
  }
  release() {
    this.target?.dispose();
    this.target = undefined;
    this.shader.uniforms.image.value = null;
  }
}
