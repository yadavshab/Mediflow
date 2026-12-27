export default function Scene(){
return <svg className="scene" aria-hidden viewBox="0 0 640 222">
<defs>
<g id="tree"><path d="M0 0V-54" stroke="#3f3f46" strokeWidth="4"/><path d="M0 -14C-36 -14 -14 -77 0 -83C18 -81 32 -15 0 -14" fill="currentColor"/><path d="M0 0V-60M0 -34L-9 -45M0 -25L9 -38" stroke="#52525b" strokeWidth="2" fill="none"/></g>
<g id="wheel"><circle r="16" fill="#18181b"/><circle r="9" fill="#d4d4d8"/><circle r="4" fill="#38bdf8"/></g>
</defs>
<circle cx="411" cy="111" r="95" fill="#0d161d" stroke="#1e293b" strokeWidth="1.5"/>
<path fill="#1f2937" d="M55 101q5-12 25-10q18-36 44-3q17-4 24 13M431 53q6-13 19-10q20-36 49-4q23-4 30 14"><animateTransform attributeName="transform" type="translate" values="0 0; 6 0; 0 0" dur="7s" repeatCount="indefinite"/></path>
<g fill="#121212">{[78,104,138,188,232,280,373,413,471,510,539].map((x,i)=><rect key={x} x={x} y={105-i*37%55} width="42" height={82+i*37%55}/>)}</g>
<path d="M45 187Q57 145 100 158Q110 125 148 151Q160 102 230 150L480 145Q509 115 533 143Q567 118 584 163Q612 150 623 187" fill="#18181b"/>
<g transform="translate(0 1)">
<path d="M175 186V91H473V186" fill="#141414" stroke="#3f3f46" strokeWidth="1.5"/><path d="M473 91L502 102V186H473" fill="#262626"/>
<path fill="none" d="M171 91H473L502 102M182 87H468" stroke="#64748b" strokeWidth="6"/>
{[191,223,403,435].map(x=><g key={x}>{[105,134,163].map(y=><g key={y}><rect x={x} y={y} width="20" height="16" fill="#1e293b"/><path d={'M'+x+' '+y+'h20l-20 13'} fill="#38bdf8" opacity=".45"/></g>)}</g>)}
<path d="M257 185V45H377V185" fill="#18181b" stroke="#52525b" strokeWidth="1.5"/><path d="M377 45L395 53V185H377" fill="#27272a"/>
<path d="M251 45H377L399 54" fill="none" stroke="#94a3b8" strokeWidth="7"/>
<path d="M317 55V85M302 70H332" stroke="#ef4444" strokeWidth="10"/>
{[96,120].map(y=><g key={y}>{[270,290,310,330,350].map(x=><rect key={x} x={x} y={y} width="15" height="15" fill="#38bdf8" opacity=".45"/>)}</g>)}
<path d="M282 185V148H352V185" fill="#27272a"/><path d="M298 185V152H336V185" fill="#38bdf8" opacity=".35"/><path d="M317 151V186" stroke="#d4d4d8" strokeWidth="3"/><path d="M272 148H362" stroke="#94a3b8" strokeWidth="8"/>
</g>
{[113,149,238,410,517,552].map((x,i)=><use key={x} href="#tree" transform={'translate('+x+' 189) scale(' +[.79,1.23,.75,.83,1.4,.94][i]+')'} color={['#143326','#1c2e26','#162922'][i%3]}/>)}
<path d="M30 189H629" stroke="#52525b" strokeWidth="2"/>
<ellipse cx="202" cy="207" rx="131" ry="5" fill="#27272a" opacity=".5"/>
<g transform="translate(91 124)">
<animateTransform attributeName="transform" type="translate" values="91 124; 91 122; 91 124" dur="2.2s" repeatCount="indefinite"/>
<rect x="118" y="-6" width="15" height="10" rx="4" fill="#ef4444"><animate attributeName="opacity" values="1;0.3;1" dur="0.9s" repeatCount="indefinite"/></rect>
<path d="M0 65V7Q0 0 9 0H131Q140 0 146 7L168 33L190 39Q197 42 197 53V67H0Z" fill="#18181b" stroke="#ffffff" strokeWidth="2"/>
<path d="M110 8H134Q138 8 142 13L157 32H110Z" fill="#0ea5e9" opacity=".65"/><path d="M121 8L139 32H150L131 8" fill="#38bdf8" opacity=".55"/>
<rect x="12" y="9" width="31" height="22" rx="4" fill="#1e293b"/>
<path d="M0 44H196" stroke="#ef4444" strokeWidth="6"/><path d="M70 8V33M57 20H83" stroke="#ef4444" strokeWidth="8"/>
<path d="M102 4V64M163 35V53" stroke="#52525b" strokeWidth="2"/>
<rect y="60" width="201" height="9" rx="3" fill="#3f3f46"/><use href="#wheel" x="39" y="66"/><use href="#wheel" x="157" y="66"/>
</g>
<path d="M168 42q8-2 13 6q4-9 12-11M205 24q5-2 9 4q2-6 8-8M544 46q7 0 10 6q3-8 10-8" stroke="#52525b" strokeWidth="2" fill="none"/>
</svg>}
