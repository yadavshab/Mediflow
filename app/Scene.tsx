export default function Scene(){
return <svg className="scene" aria-hidden viewBox="0 0 640 222">
<defs>
<g id="tree"><path d="M0 0V-54" stroke="#47796c" strokeWidth="4"/><path d="M0 -14C-36 -14 -14 -77 0 -83C18 -81 32 -15 0 -14" fill="currentColor"/><path d="M0 0V-60M0 -34L-9 -45M0 -25L9 -38" stroke="#3f806c" strokeWidth="2" fill="none"/></g>
<g id="wheel"><circle r="16" fill="#193f3b"/><circle r="9" fill="#e4ebe5"/><circle r="4" fill="#779994"/></g>
</defs>
<circle cx="411" cy="111" r="95" fill="#f5dca2"/>
<path fill="#fff" d="M55 101q5-12 25-10q18-36 44-3q17-4 24 13M431 53q6-13 19-10q20-36 49-4q23-4 30 14"/>
<g fill="#dce6dd">{[78,104,138,188,232,280,373,413,471,510,539].map((x,i)=><rect key={x} x={x} y={105-i*37%55} width="42" height={82+i*37%55}/>)}</g>
<path d="M45 187Q57 145 100 158Q110 125 148 151Q160 102 230 150L480 145Q509 115 533 143Q567 118 584 163Q612 150 623 187" fill="#aacdb7"/>
<g transform="translate(0 1)">
<path d="M175 186V91H473V186" fill="#fefef6"/><path d="M473 91L502 102V186H473" fill="#8bb8aa"/>
<path fill="none" d="M171 91H473L502 102M182 87H468" stroke="#397f73" strokeWidth="6"/>
{[191,223,403,435].map(x=><g key={x}>{[105,134,163].map(y=><g key={y}><rect x={x} y={y} width="20" height="16" fill="#57988f"/><path d={'M'+x+' '+y+'h20l-20 13'} fill="#82bab4"/></g>)}</g>)}
<path d="M257 185V45H377V185" fill="#fffef7"/><path d="M377 45L395 53V185H377" fill="#9bc3b8"/>
<path d="M251 45H377L399 54" fill="none" stroke="#25695e" strokeWidth="7"/>
<path d="M317 55V85M302 70H332" stroke="#e67456" strokeWidth="10"/>
{[96,120].map(y=><g key={y}>{[270,290,310,330,350].map(x=><rect key={x} x={x} y={y} width="15" height="15" fill="#56968d"/>)}</g>)}
<path d="M282 185V148H352V185" fill="#30786e"/><path d="M298 185V152H336V185" fill="#9bcfc6"/><path d="M317 151V186" stroke="#fff" strokeWidth="3"/><path d="M272 148H362" stroke="#12594e" strokeWidth="8"/>
</g>
{[113,149,238,410,517,552].map((x,i)=><use key={x} href="#tree" transform={'translate('+x+' 189) scale(' +[.79,1.23,.75,.83,1.4,.94][i]+')'} color={['#79ad87','#448b74','#80b898'][i%3]}/>)}
<path d="M30 189H629" stroke="#749e87" strokeWidth="2"/>
<ellipse cx="202" cy="207" rx="131" ry="5" fill="#8da192" opacity=".25"/>
<g transform="translate(91 124)">
<rect x="118" y="-6" width="15" height="10" rx="4" fill="#e56546"/>
<path d="M0 65V7Q0 0 9 0H131Q140 0 146 7L168 33L190 39Q197 42 197 53V67H0Z" fill="#fff" stroke="#32655a" strokeWidth="2"/>
<path d="M110 8H134Q138 8 142 13L157 32H110Z" fill="#357c74"/><path d="M121 8L139 32H150L131 8" fill="#689e93"/>
<rect x="12" y="9" width="31" height="22" rx="4" fill="#397d76"/>
<path d="M0 44H196" stroke="#e77251" strokeWidth="7"/><path d="M70 8V33M57 20H83" stroke="#df6546" strokeWidth="8"/>
<path d="M102 4V64M163 35V53" stroke="#aac4b9" strokeWidth="2"/>
<rect y="60" width="201" height="9" rx="3" fill="#23594e"/><use href="#wheel" x="39" y="66"/><use href="#wheel" x="157" y="66"/>
</g>
<path d="M168 42q8-2 13 6q4-9 12-11M205 24q5-2 9 4q2-6 8-8M544 46q7 0 10 6q3-8 10-8" stroke="#588579" strokeWidth="2" fill="none"/>
</svg>}
