css='''<meta charset=utf8><style>
@font-face{font-family:I;src:url(Inter-Regular.ttf);font-weight:400}@font-face{font-family:I;src:url(Inter-Medium.ttf);font-weight:500}@font-face{font-family:I;src:url(Inter-SemiBold.ttf);font-weight:600}@font-face{font-family:T;src:url(InterTight-ExtraBold.ttf)}
*{box-sizing:border-box;margin:0}body{font-family:I;background:#E7E8EC;color:#0A0B0D;width:2140px;padding:56px 50px;-webkit-font-smoothing:antialiased}
h1{font:56px T;letter-spacing:-.03em}.lead{font-size:24px;color:#555B66;margin:10px 0 44px}
.par{display:inline-flex;gap:18px;align-items:flex-start}.fila{display:flex;justify-content:space-between}
.cap{font:30px T;margin-bottom:14px}.tag{font-size:17px;font-weight:600;color:#6B717C;margin-bottom:10px}
.an{width:250px}.an img{width:250px;border-radius:30px;display:block;filter:saturate(.9)}
.f{width:393px;height:852px;background:#fff;border-radius:52px;overflow:hidden;position:relative;box-shadow:0 30px 60px -20px #1a1d2540,0 0 0 9px #0A0B0D}
.st{position:absolute;top:18px;left:0;right:0;padding:0 34px 0 48px;font-weight:600;font-size:16px;z-index:5;display:flex;justify-content:space-between}
.t{font-family:T;letter-spacing:-.025em}.m{color:#646A75;font-size:13px}.fx{display:flex;align-items:center}.sb{justify-content:space-between}
.pill{height:36px;border-radius:18px;padding:0 14px;font-size:14px;font-weight:600;display:inline-flex;align-items:center;gap:6px;background:#F0F1F4}
.vid{background:#0A0B0D73;color:#fff;backdrop-filter:blur(14px)}
.bar{position:absolute;bottom:0;left:0;right:0;height:82px;background:#fff;border-top:1px solid #E8E9ED;display:flex;justify-content:space-around;padding:10px 8px;font-size:11px;font-weight:600;color:#646A75;text-align:center}
.bar svg{display:block;margin:0 auto 3px;width:24px;height:24px}.bar .on{color:#0A0B0D}.bar .on i{background:linear-gradient(#E9EAEE,#C9CCD4)}.bar i{display:block;width:52px;height:29px;border-radius:15px;padding-top:2px;margin:0 auto 2px}
svg{fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}
.av{width:36px;height:36px;border-radius:18px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600}
</style>'''
I={'inicio':'<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>','cli':'<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>','ev':'<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>','rec':'<path d="M12 21s7-6.5 7-11.5A7 7 0 005 9.500C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>','mas':'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>','busca':'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.500-4.500"/>','ab':'<path d="M7 10l5 5 5-5"/>','der':'<path d="M9 6l6 6-6 6"/>','izq':'<path d="M15 6l-6 6 6 6"/>','ok':'<path d="M6 12.500l4 4 8-9"/>','x':'<path d="M7 7l10 10M17 7L7 17"/>','rel':'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>','baja':'<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'}
def ic(n,s=18,k=''): return f'<svg viewBox="0 0 24 24" style="width:{s}px;height:{s}px;{k}">{I[n]}</svg>'
def st(c): return f'<div class=st style="color:{c}"><span>9:41</span><span style="font-size:13px">5G ▮▮▯</span></div>'
def bar(on): return '<div class=bar>'+''.join(f'<div class="{"on" if n==on else ""}"><i>{ic(k,24)}</i>{n}</div>' for k,n in [('inicio','Inicio'),('cli','Clientes'),('ev','Eventos'),('rec','Recintos'),('mas','Más')])+'</div>'
import math
dias=[0]*27; 
def barras(h,col,vac,hoy=26,uno=17):
  return '<div style="display:flex;align-items:flex-end;gap:4px;height:%dpx">'%h+''.join(f'<div style="flex:1;border-radius:3px;height:{100 if i==uno else 5}%;background:{col if i==uno else vac}"></div>' for i in range(27))+'</div>'
G='linear-gradient(120deg,#0B7A4B,#0E5F86 55%,#1F4FD8)'
def foto(u,p='50% 50%',s='cover'): return f'background:url({u}) {p}/{s}'
F=foto('feria.png','0% 50%'); P=foto('prueba.webp','49% 68%')
lanz=lambda m,t:f'<div style="text-align:center;font-size:12px;font-weight:600"><img src=mod-{m}.png width=50 height=50 style="display:block;margin:0 auto 6px;object-fit:contain">{t}</div>'
inicio=f'''<div class=f>{st('#fff')}
<div style="height:418px;{F};position:relative;color:#fff"><div style="position:absolute;inset:0;background:linear-gradient(#0A0B0D70,#0A0B0D00 28%,#0A0B0D00 42%,#160B2ED9 88%)"></div>
<div class="fx sb" style="position:absolute;top:56px;left:18px;right:18px"><span class="pill vid">Todos los clientes {ic('ab',16)}</span><span class="av vid">EP</span></div>
<div style="position:absolute;left:20px;right:20px;bottom:38px"><div class="fx" style="align-items:flex-end;gap:12px"><div class=t style="font-size:86px;line-height:.82">19</div><div style="font-size:15px;font-weight:600;line-height:1.25;padding-bottom:1px">días para abrir<br>la venta</div></div>
<div class="fx sb" style="margin-top:16px"><div><div class=t style="font-size:21px">Feria de Puebla 2027</div><div style="font-size:13px;opacity:.86;margin-top:3px">Vie 15 ene, 10:00 · 20,000 boletos</div></div><span class=av style="background:#fff;color:#0A0B0D;width:44px;height:44px;border-radius:22px">{ic('der',20)}</span></div></div></div>
<div style="background:#fff;border-radius:26px 26px 0 0;margin-top:-22px;position:relative;padding:20px 18px 0">
<div class="fx sb" style="padding:0 6px">{lanz('boletos','Órdenes')}{lanz('reportes','Reportes')}{lanz('pago','Cuentas')}{lanz('eventos','Nuevo evento')}</div>
<div style="background:{G};color:#fff;border-radius:22px;padding:16px 18px 14px;margin-top:18px"><div class="fx sb"><div><div style="font-size:13px;opacity:.85">Cobrado en diciembre</div><div class=t style="font-size:38px;line-height:1.05;margin-top:2px">$1</div></div><div style="text-align:right;font-size:13px;line-height:1.5"><b style="font-weight:600">1 boleto</b><br><span style="opacity:.85">Hoy $0</span></div></div><div style="margin-top:8px">{barras(38,'#fff','#ffffff45')}</div></div>
<div class="fx" style="margin-top:16px;gap:12px"><span class=av style="background:#FFF1D6;color:#9A5B00;width:42px;height:42px;border-radius:14px">{ic('rel',22)}</span><div style="flex:1"><div style="font-size:15px;font-weight:600">3 compras sin terminar</div><div class=m>Prueba de pago de $1</div></div><span style="color:#9aa0ab">{ic('der',18)}</span></div>
</div>{bar('Inicio')}</div>'''
def aro(p,col,txt): 
  c=2*math.pi*20; return f'<div style="position:relative;width:48px;height:48px"><svg viewBox="0 0 48 48" style="width:48px;height:48px;transform:rotate(-90deg)"><circle cx=24 cy=24 r=20 stroke="#ECEDF1" stroke-width=5 /><circle cx=24 cy=24 r=20 stroke="{col}" stroke-width=5 stroke-dasharray="{c*p} {c}"/></svg><div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600">{txt}</div></div>'
def evr(bg,t,a,b,col): return f'<div class=fx style="gap:12px;margin-top:12px"><div style="width:62px;height:62px;border-radius:14px;{bg};flex:none"></div><div style="flex:1"><div style="font-size:15px;font-weight:600">{t}</div><div class=m style="margin-top:2px">{a}</div></div><div style="text-align:right"><div class=t style="font-size:19px;color:{col}">{b[0]}</div><div class=m style="font-size:12px">{b[1]}</div></div></div>'
ini=lambda l,c:f'background:{c};display:flex;align-items:center;justify-content:center;color:#ffffffcc;font:30px T"'+f'data-l="{l}'
reportes=f'''<div class=f>{st('#0A0B0D')}<div style="padding:58px 18px 0">
<div class="fx sb"><div class=fx style="gap:6px;margin-left:-6px">{ic('izq',26)}<span class=t style="font-size:26px">Reportes</span></div><span class=pill>Todos {ic('ab',16)}</span></div>
<div style="display:flex;background:#F0F1F4;border-radius:13px;padding:3px;margin-top:16px;font-size:13px;font-weight:600;text-align:center"><div style="flex:1;padding:8px;background:#0A0B0D;color:#fff;border-radius:10px">Mes</div><div style="flex:1;padding:8px">7 días</div><div style="flex:1;padding:8px">30 días</div><div style="flex:1;padding:8px">90 días</div></div>
<div style="background:{G};color:#fff;border-radius:24px;padding:18px;margin-top:14px"><div style="font-size:13px;opacity:.85">Cobrado en diciembre</div><div class="fx sb"><div class=t style="font-size:50px;line-height:1.05">$1</div><div style="text-align:right;font-size:12px;opacity:.9;line-height:1.4">Mejor día<br><b style="font-size:14px;font-weight:600">Vie 18</b></div></div>
<div style="margin-top:12px">{barras(86,'#fff','#ffffff3d')}</div><div class="fx sb" style="font-size:11px;opacity:.8;margin-top:7px"><span>1 dic</span><span>14 dic</span><span>27 dic</span></div>
<div class="fx sb" style="border-top:1px solid #ffffff33;margin-top:12px;padding-top:12px;font-size:12px"><div><b style="font-size:16px;font-weight:600">$0.85</b><br>netos</div><div><b style="font-size:16px;font-weight:600">1</b><br>boleto</div><div><b style="font-size:16px;font-weight:600">$1</b><br>promedio</div></div></div>
<div class=t style="font-size:20px;margin-top:20px">De cada compra que empieza</div>
<div style="display:flex;gap:3px;margin-top:11px;height:14px"><div style="flex:1;background:#0B7A4B;border-radius:7px 2px 2px 7px"></div><div style="flex:3;background:#F2B33D;border-radius:2px"></div><div style="flex:4;background:#E5484D;border-radius:2px 7px 7px 2px"></div></div>
<div class="fx sb" style="margin-top:9px;font-size:13px"><span><b style="font-weight:600">1</b> pagada</span><span><b style="font-weight:600">3</b> sin terminar</span><span><b style="font-weight:600">4</b> rechazadas</span></div>
<div class=t style="font-size:20px;margin-top:20px">Tus eventos</div>
{evr(F,'Feria de Puebla 2027','20,000 boletos',('19 días','para la venta'),'#C2137A')}
{evr(P,'Prueba de pago de $1','1 boleto · $1',('1','vendido'),'#0B7A4B')}
</div>{bar('Más')}</div>'''
def ord(bg,ico,ci,t,a,m,mc,b,op=1): return f'<div class=fx style="gap:12px;padding:9px 0"><div style="width:50px;height:50px;border-radius:13px;{bg};position:relative;flex:none;{"filter:grayscale(1) opacity(.65)" if op<1 else ""}"></div><span class=av style="width:22px;height:22px;background:{ci};color:#fff;margin-left:-28px;margin-top:36px;border:2px solid #fff;z-index:1;flex:none">{ic(ico,13,"stroke-width:3")}</span><div style="flex:1"><div style="font-size:15px;font-weight:600">{t}</div><div class=m style="margin-top:2px">{a}</div></div><div style="text-align:right"><div style="font-size:{17 if op==1 else 15}px;font-weight:600;color:{mc}">{m}</div><div class=m style="font-size:12px">{b}</div></div></div>'
dia=lambda d,t:f'<div class="fx sb" style="margin-top:14px;padding-bottom:4px;border-bottom:1px solid #E8E9ED"><span class=t style="font-size:17px">{d}</span><span class=m>{t}</span></div>'
ordenes=f'''<div class=f>{st('#0A0B0D')}<div style="padding:58px 18px 0">
<div class="fx sb"><div class=fx style="gap:6px;margin-left:-6px">{ic('izq',26)}<span class=t style="font-size:26px">Órdenes</span></div><div class=fx style="gap:8px"><span class=pill>Todos {ic('ab',16)}</span><span class=av style="background:#F0F1F4">{ic('busca',19)}</span></div></div>
<div style="background:#0A0B0D;color:#fff;border-radius:24px;padding:18px;margin-top:16px"><div class="fx sb"><div><div style="font-size:13px;opacity:.7">Cobrado</div><div class=t style="font-size:44px;line-height:1.05">$1</div></div><div style="text-align:right;font-size:13px;line-height:1.45"><span style="opacity:.7">Se pagó</span><br><b style="font-weight:600;font-size:16px">1 de 8 compras</b></div></div>
<div style="display:flex;gap:3px;margin-top:14px;height:10px"><div style="flex:1;background:#2FCB86;border-radius:5px 2px 2px 5px"></div><div style="flex:3;background:#F2B33D;border-radius:2px"></div><div style="flex:4;background:#F0565B;border-radius:2px 5px 5px 2px"></div></div></div>
<div style="display:flex;gap:7px;margin-top:14px;white-space:nowrap"><span class=pill style="background:#0A0B0D;color:#fff;padding:0 12px;font-size:13px">Todas 8</span><span class=pill style="padding:0 11px;font-size:13px">Pagadas 1</span><span class=pill style="padding:0 11px;font-size:13px">Sin terminar 3</span><span class=pill style="padding:0 11px;font-size:13px">Rechazadas 4</span></div>
{dia('Ayer','Nada cobrado')}{ord(P,'rel','#D98E04','Juan Perez','No terminó de pagar · 20:17','$1','#646A75','Web',.5)}
{dia('Viernes 25 dic','Nada cobrado')}{ord(P,'x','#D9363B','Juan Perez','3 intentos rechazados','$2','#646A75','cada uno',.5)}
{dia('Jueves 24 dic','Nada cobrado')}{ord(P,'rel','#D98E04','Juan Perez','No terminó de pagar · 16:29','$2','#646A75','Web',.5)}
{dia('Viernes 18 dic','<b style="font-weight:600;color:#0B7A4B">$1 cobrado</b>')}{ord(P,'ok','#0B7A4B','Adam Del Pozo Ontiveros','Pagada · 18:30','$1','#0A0B0D','Web')}
</div>{bar('Más')}</div>'''
def par(t,a,b): return f'<div><div class=cap>{t}</div><div class=par><div class=an><div class=tag>Hoy</div><img src={a}></div><div><div class=tag>Propuesta</div>{b}</div></div></div>'
open('r.html','w').write(css+'<h1>App del equipo: nueva composición</h1><div class=lead>Con los datos de tus capturas, no con cifras inventadas.</div><div class=fila>'+par('Inicio','a1.png',inicio)+par('Reportes','a2.png',reportes)+par('Órdenes','a3.png',ordenes)+'</div>')
