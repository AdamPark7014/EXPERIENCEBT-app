R='file:///home/user/experiencebt-app/apps/'
F=R+'mobile-public/ios/Resources/Fonts/'; D=R+'mobile-public/android/app/src/main/res/drawable-nodpi/'; B=R+'web/public/auto-banco/'
MK=R+'corporate/public/brand/ebt-mark.svg'
css=f'''<meta charset=utf8><style>
@font-face{{font-family:I;font-weight:400;src:url({F}Inter-Regular.ttf)}}@font-face{{font-family:I;font-weight:500;src:url({F}Inter-Medium.ttf)}}@font-face{{font-family:I;font-weight:600;src:url({F}Inter-SemiBold.ttf)}}@font-face{{font-family:T;src:url({F}InterTight-ExtraBold.ttf)}}
*{{box-sizing:border-box;margin:0}}body{{font:15px/1.4 I;width:1352px;background:#dfe3e8;padding:44px 40px;color:#0b0d10}}
h1{{font:400 40px/1.1 T;letter-spacing:-1.2px}}.cols{{display:grid;grid-template-columns:repeat(3,390px);gap:51px;margin-top:30px}}.cap{{font:400 22px T;letter-spacing:-.4px}}.sub{{color:#4b5360;margin:2px 0 14px;height:42px}}
.t{{--f:#f2f4f7;--s:#fff;--s2:#e9edf2;--x:#0b0d10;--a:#59616e;--l:#e1e5ea;--cta:linear-gradient(100deg,#0f7a43,#0b6b7a 50%,#1d4ed8);width:390px;height:844px;overflow:hidden;position:relative;background:var(--f);color:var(--x);border-radius:44px;box-shadow:0 20px 50px #0b0d1026}}
.o{{--f:#050608;--s:#13161b;--s2:#20242b;--x:#f4f6f8;--a:#a3abb7;--l:#282d35}}
.p{{padding:18px 18px 0}}.st{{height:30px;font-weight:600;padding-left:16px}}.fx{{display:flex;align-items:center;gap:12px}}.sb{{justify-content:space-between}}.g{{flex:1;min-width:0}}
.big{{font:400 32px/1.06 T;letter-spacing:-1px}}.m{{font:400 21px/1.15 T;letter-spacing:-.4px}}.r{{font-weight:600;font-size:16px}}.n{{font-size:14px;color:var(--a)}}
.c{{background:var(--s);border-radius:24px}}.o .c{{box-shadow:inset 0 0 0 1px var(--l)}}.btn{{height:52px;border-radius:26px;background:var(--cta);color:#fff;font-weight:600;font-size:17px;display:grid;place-items:center}}
.cro{{background:linear-gradient(135deg,#fff,#d3d8df 28%,#9aa2ad 50%,#f1f4f7 66%,#b4bbc5 86%,#e7ebf0);color:#0b0d10}}
.bar{{position:absolute;left:16px;right:16px;bottom:20px;height:64px;border-radius:32px;background:var(--s);display:flex;padding:6px;box-shadow:0 8px 28px #0003;align-items:center;font-size:12px;font-weight:600;color:var(--a);text-align:center}}.o .bar{{box-shadow:inset 0 0 0 1px var(--l)}}.bar div{{flex:1}}.bar .s{{height:52px;border-radius:26px;display:grid;place-items:center;color:#0b0d10}}
.li{{padding:12px 14px;border-bottom:1px solid var(--l)}}.li:last-child{{border:0}}.ch{{color:var(--a);font-size:20px}}.foto{{background-size:cover;background-position:center;border-radius:16px;flex:none}}
</style>'''
SV=['<path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6"/>','<circle cx="11" cy="11" r="7"/><path d="M16 16l5 5"/>','<path d="M4 7h16v3.5a1.5 1.5 0 000 3V17H4v-3.5a1.5 1.5 0 000-3zM14 7v10"/>','<circle cx="12" cy="8" r="4"/><path d="M4 20c1-5 15-5 16 0"/>']
sv=lambda k,s=20:f'<svg width={s} height={s} viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=2 stroke-linecap=round stroke-linejoin=round style="display:block;margin:0 auto 2px">{SV[k]}</svg>'
bar=lambda i:'<div class=bar>'+''.join(f'<div class="{"s cro" if k==i else ""}"><div>{sv(k)}{n}</div></div>' for k,n in enumerate(['Inicio','Buscar','Mis boletos','Cuenta']))+'</div>'
ic=lambda n,o,s=44:f'<img src="{D}mod_{n}_{"oscuro" if o else "claro"}.webp" width={s} height={s} style="flex:none">'
ph=lambda f,w,h,e='':f'<div class=foto style="width:{w}px;height:{h}px;background-image:url({f});{e}"></div>'
FE=D+'feria_portada.webp'
def ini(o):
  cat=''.join(f'<div style="text-align:center;font-size:13px;font-weight:600">{ic(i,o,52)}<br>{n}</div>' for i,n in [('musica','Música'),('mascara','Teatro'),('trofeo','Deporte'),('ninos','Familia'),('rueda','Ferias')])
  ev=lambda f,t,d,p:f'<div class="li fx">{ph(B+f,66,66)}<div class=g><div class=r>{t}</div><div class=n>{d}</div></div><div class=r>{p}</div></div>'
  return f'''<div class="t {'o' if o else ''}"><div class=p><div class=st>9:41</div><div class="fx sb"><div class=fx style="gap:10px"><img src="{MK}" width=38 style="{'' if o else 'filter:drop-shadow(0 1px 1px #0006)'}"><div class=m>ExperienceBT</div></div><div class="cro fx" style="width:40px;height:40px;border-radius:20px;justify-content:center">{sv(3)}</div></div>
<div class=big style="margin:18px 0 14px">¿Qué quieres<br>vivir hoy?</div>
<div style="height:226px;border-radius:26px;background:linear-gradient(#0000 35%,#000d),url({B}concierto-4.webp) 50%/cover;color:#fff;padding:16px;display:flex;align-items:end;gap:10px"><div class=g><div class=m style="font-size:25px">Noche de Rock</div><div style="font-size:14px">Sáb 20 mar · Explanada, Puebla</div></div><div class=btn style="height:44px;padding:0 18px;font-size:15px">Boletos</div></div>
<div class="fx sb" style="margin:18px 2px 16px;gap:4px">{cat}</div>
<div class="fx sb" style="margin-bottom:10px"><div class=m>Próximos eventos</div><div class="r n">Ver todos</div></div>
<div class=c><div class="li fx">{ph(FE,66,66,'background-position:12% 50%')}<div class=g><div class=r>Feria de Puebla 2027</div><div class=n>22 abr – 9 may · Puebla</div></div><div class=r>$50</div></div>{ev('circo-3.webp','El show de payasos','Dom 25 abr · Puebla','$180')}{ev('fiesta-3.webp','Festival familiar','Vie 14 may · Cholula','$220')}</div></div>{bar(0)}</div>'''
def fer(o):
  k='#ff3fa4' if o else '#e6007e'
  z=''.join(f'<div class="li fx"><i style="width:12px;height:12px;border-radius:6px;background:{c}"></i><div class="g r">{n}</div><div class=r>{p}</div></div>' for n,p,c in [('Entrada general','$50',k),('Niños menores de 5','Gratis','#ffb400')])
  return f'''<div class="t {'o' if o else ''}" style="--cta:{k}"><div style="height:330px;background:linear-gradient(#0006,#0000 30%),url({FE}) 0 50%/cover;color:#fff;padding:18px"><div class=st>9:41</div><div class="fx sb"><div class=fx style="background:#000a;border-radius:20px;height:40px;padding:0 16px 0 12px;font-weight:600;gap:8px"><span style="font-size:22px;line-height:1">‹</span><img src="{MK}" width=22>ExperienceBT</div></div></div>
<div class=p style="position:relative;margin-top:-26px;background:var(--f);border-radius:28px 28px 0 0;padding-top:22px"><div class=big>Feria de Puebla 2027</div><div class=n style="font-size:16px;margin:6px 0 16px">22 abr – 9 may · Centro Expositor</div>
<div class="c fx" style="padding:14px;margin-bottom:14px">{ic('calendario',o)}<div class=g><div class=r>La venta abre el 15 de enero</div><div class=n>Te avisamos en cuanto abra</div></div></div>
<div class=c style="margin-bottom:14px">{z}</div><div class="c fx" style="padding:14px">{ic('mapa3d',o)}<div class=g><div class=r>Recorre la feria en 3D</div><div class=n>Escenario, juegos y accesos</div></div><span class=ch>›</span></div></div>
<div style="position:absolute;left:18px;right:18px;bottom:28px" class=btn>Avisarme cuando abra</div></div>'''
def adm(o):
  t=lambda i,n:f'<div style="text-align:center;font-size:13px;font-weight:600;width:76px">{ic(i,o,54)}<br>{n}</div>'
  return f'''<div class="t {'o' if o else ''}"><div class=p><div class=st>9:41</div><div class=big style="margin-bottom:16px">Tu cuenta</div>
<div class=cro style="border-radius:26px;padding:18px;margin-bottom:14px"><div class=fx><img src="{MK}" width=52 style="filter:drop-shadow(0 1px 2px #0007)"><div class=g><div class=m>Persona de Prueba</div><div style="font-size:14px;font-weight:500">Administración de ExperienceBT</div></div></div><div class="fx sb" style="margin-top:18px;text-align:left"><div><div class=m>4</div><div style="font-size:13px;font-weight:500">Eventos</div></div><div><div class=m>312</div><div style="font-size:13px;font-weight:500">Boletos hoy</div></div><div><div class=m>$48,600</div><div style="font-size:13px;font-weight:500">Venta de hoy</div></div></div></div>
<div class=c style="padding:16px 14px;margin-bottom:14px"><div class=r style="margin:0 2px 14px">Tu trabajo</div><div class="fx sb">{t('eventos','Eventos')}{t('recibo','Órdenes')}{t('escudo','Accesos')}{t('taquilla','Taquilla')}</div><div class=btn style="margin-top:16px">Abrir la app del equipo</div></div>
<div class=c><div class="li fx">{ic('boletos',o)}<div class=g><div class=r>Mis boletos personales</div><div class=n>Los que compras para ti</div></div><span class=ch>›</span></div><div class="li fx">{ic('avisos',o)}<div class="g r">Avisos</div><span class=ch>›</span></div><div class="li fx">{ic('escudo',o)}<div class="g r">Privacidad y sesión</div><span class=ch>›</span></div></div></div>{bar(3)}</div>'''
def hoja(o): return css+f'''<h1>La app es de ExperienceBT. La Feria es un evento.</h1><div class=cols><div><div class=cap>1. Inicio</div><div class=sub>Plata de la marca y todos los eventos. Nada rosa.</div>{ini(o)}</div><div><div class=cap>2. Dentro de la Feria</div><div class=sub>El rosa solo aparece aquí. Arriba regresas a ExperienceBT.</div>{fer(o)}</div><div><div class=cap>3. Entras como administración</div><div class=sub>Tu puesto y tu trabajo primero. Lo de comprador, abajo.</div>{adm(o)}</div></div>'''
for o in (0,1): open(f'h{o}.html','w').write(hoja(o))
