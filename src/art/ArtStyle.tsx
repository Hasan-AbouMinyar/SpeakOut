// Motion for the art kit. CSS only, declared ONLY under `prefers-reduced-motion: no-preference`, so reduced motion
// gets the still composition (08 §5, ADR-013). Every art root carries `.deco`, so index.css pauses it while the mic
// is open. React 19 hoists and de-duplicates this <style> by href, so mounting it in many places is free.
const CSS = `
.art-b,.art-f,.art-p,.art-s,.art-c{transform-box:fill-box;transform-origin:center}
@media (prefers-reduced-motion: no-preference){
@keyframes art-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-5px)}}
@keyframes art-pop{0%{transform:scale(.4);opacity:0}70%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
@keyframes art-twinkle{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(.55);opacity:.55}}
@keyframes art-drift{0%,100%{transform:translate(0,0)}50%{transform:translate(4px,-3px)}}
@keyframes art-fall{0%{transform:translate(0,-70px) rotate(0);opacity:0}10%{opacity:1}100%{transform:translate(var(--x,0),90px) rotate(var(--r,360deg));opacity:0}}
@keyframes art-rain{0%{transform:translate(0,-12vh) rotate(0);opacity:0}8%{opacity:1}100%{transform:translate(var(--x,0),105vh) rotate(var(--r,540deg));opacity:0}}
.art-f{animation:art-float 3.4s ease-in-out infinite;animation-delay:var(--d,0s)}
.art-p{animation:art-pop .55s cubic-bezier(.34,1.56,.64,1) both;animation-delay:var(--d,0s)}
.art-p>.art-f{animation-delay:calc(var(--d,0s) + .6s)}
.art-s{animation:art-twinkle 2.6s ease-in-out infinite;animation-delay:var(--d,0s)}
.art-b{animation:art-drift 9s ease-in-out infinite;animation-delay:var(--d,0s)}
.art-c{animation:art-fall 2.4s cubic-bezier(.3,.6,.5,1) var(--d,0s) 2 both}
.art-rain>i{animation:art-rain var(--t,2.8s) cubic-bezier(.3,.6,.5,1) var(--d,0s) 2 both}
}
.art-rain>i{position:absolute;top:0;display:block;border-radius:2px}
@media (prefers-reduced-motion: reduce){.art-rain{display:none}}
`
export function ArtStyle() {
  return <style href="the-run-art" precedence="default">{CSS}</style>
}
