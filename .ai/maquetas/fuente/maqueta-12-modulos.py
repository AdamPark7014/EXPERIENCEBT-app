S=lambda p,w=22:f'<svg width="{w}" height="{w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">{p}</svg>'
I=dict(
 casa='<path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
 cal='<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',
 ord='<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>',
 edif='<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>',
 mod='<rect x="4" y="4" width="6.6" height="6.6" rx="2"/><rect x="13.4" y="4" width="6.6" height="6.6" rx="2"/><rect x="4" y="13.4" width="6.6" height="6.6" rx="2"/><rect x="13.4" y="13.4" width="6.6" height="6.6" rx="2"/>',
 lupa='<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
 atras='<path d="M15 5l-7 7 7 7"/>', chat='<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
 bol='<path d="M3 8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2.5a1.5 1.5 0 0 0 0 3V16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.5a1.5 1.5 0 0 0 0-3zM14 7v10"/>',
 caja='<rect x="3" y="10" width="18" height="10" rx="2"/><path d="M6 10V5h9v5M9 15h6"/>',
 ajuste='<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 scan='<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10"/>',
 gente='<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.500-6s6 2 6.500 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>',
 cora='<path d="M12 20S4 15 4 9.500A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.500C20 15 12 20 12 20z"/>',
 user='<circle cx="12" cy="8" r="4"/><path d="M4 21c.6-4.500 3.600-7 8-7s7.400 2.500 8 7"/>',
 flecha='<path d="M7 17L17 7M9 7h8v8"/>', act='<path d="M3 12h4l3-7 4 14 3-7h4"/>')
def ic(n,w=22): return S(I[n],w)
def bar(tabs,sel):
    return '<div class="barra">'+''.join(f'<div class="tab {"s" if i==sel else ""}"><i>{ic(a)}{"<b class=pt></b>" if c else ""}</i><span>{t}</span></div>' for i,(a,t,c) in enumerate(tabs))+'</div>'
def grid(xs): return '<div class="rej">'+''.join(f'<div class="lz"><div class="ico"><img src="../img/{f}.webp">{f"<em>{n}</em>" if n else ""}</div><span>{t}</span></div>' for f,t,n in xs)+'</div>'
def cab(t,e=''): return f'<div class="cab"><h2>{t}</h2><span>{e}</span></div>'
def tile(cls,ico,t,s,extra='',st=''): return f'<div class="t {cls}" style="{st}">{f"<img class=g src=../img/{ico}.webp>" if ico else ""}{extra}<div class="tx"><h3>{t}</h3><p>{s}</p></div></div>'
barras='<div class="bs">'+''.join(f'<u style="height:{h}%"></u>' for h in [6,6,6,6,6,6,6,6,92,6,6,6,6,6])+'</div>'
def tel(foto,cabeza,cuerpo,barra,osc=False,hora='9:41',alto=250):
    return f'<div class="tel {"osc" if osc else ""}"><div class="fo" style="height:{alto}px;background-image:url(../img/{foto})"></div><div class="velo" style="height:{alto}px"></div><div class="hora"><b>{hora}</b><b>5G ▮▮▯</b></div><div class="cz" style="height:{alto-24}px">{cabeza}</div><div class="hoja">{cuerpo}</div><div class="desv"></div>{barra}</div>'
busca=lambda t:f'<div class="bus">{ic("lupa",20)}<span>{t}</span></div>'
def cabeza(t,s,av): return f'<div class="tt"><div><h1>{t}</h1>{f"<p>{s}</p>" if s else ""}</div><div class="av">{av}</div></div>'

plat=lambda osc: tel('acceso_fondo.webp',cabeza('Módulos','','AD')+busca('Módulo, evento, cliente o folio'),
 cab('Favoritos','Editar')+'<div class="bento">'+
 tile('foto alta','','Eventos','La Feria abre su venta en 18 días','<div class="n">18</div>','background-image:linear-gradient(180deg,transparent 30%,#1a0733f2 82%),url(../img/feria_rueda.webp)')+
 tile('cta','','Contabilidad','$1 en diciembre',barras)+
 tile('negro','','Ventas','1 de 8 se pagó','<div class="seg"><u style="flex:1;background:#2ecc8f"></u><u style="flex:3;background:#f2b23e"></u><u style="flex:4;background:#f0525a"></u></div>')+'</div>'+
 cab('Todos')+grid([('eq_mod_clientes','Clientes',0),('eq_mod_llegar','Recintos',0),('eq_mod_reportes','Reportes',0),('mod_chat_claro','Mensajes',3),('eq_mod_cortes','Liquidaciones',0),('eq_mod_equipo','Operadores',0),('eq_mod_escudo','Auditoría',0),('eq_mod_eventos','Nuevo evento',0)]),
 bar([('casa','Inicio',0),('cal','Eventos',0),('ord','Ventas',0),('edif','Clientes',0),('mod','Módulos',0)],4),osc,alto=206)

org=tel('feria_rueda.webp',f'<div class="tt"><div class="vid">{ic("atras",20)}</div><div class="vid">{ic("lupa",20)}</div></div><div class="cu"><b>18</b><div><h4>días para abrir la venta</h4><p>Feria de Puebla 2027</p></div></div>',
 '<div class="bento">'+
 tile('negro ancha','','20,000 lugares','La venta abre el 15 de enero','<div class="aro"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="32" stroke="#ffffff22" stroke-width="9" fill="none"/><circle cx="40" cy="40" r="32" stroke="url(#g)" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="2 300" transform="rotate(-90 40 40)"/></svg><i>0%</i></div>')+
 tile('claro','eq_mod_calendario','Fechas y precios','Horarios y zonas')+
 tile('claro','eq_mod_ventas','Ventas','Cada compra al momento')+'</div>'+
 cab('Administrar','Editar')+grid([('mod_chat_claro','Mensajes',2),('eq_mod_taquilla','Taquillas',0),('eq_mod_accesos','Escáner',0),('eq_mod_equipo','Equipo',0),('mod_regalo_claro','Cortesías',0),('mod_reloj_claro','Lista de espera',0),('eq_mod_reportes','Reportes',0),('eq_mod_pagina','Página',0)]),
 bar([('casa','Evento',0),('ord','Ventas',0),('scan','Escáner',0),('chat','Mensajes',1),('mod','Módulos',0)],0),alto=250)

taq=tel('atr-noche-1080.webp',cabeza('Taquilla 2','Turno abierto desde las 10:00','LM')+busca('Folio, nombre o correo'),
 '<div class="bento">'+
 tile('cta ancha gde','mod_comprar_claro','Vender','Efectivo o tarjeta, en tres toques',f'<div class="fl">{ic("flecha",22)}</div>')+
 tile('negro','','Caja','42 ventas en este turno','<div class="cif">$8,400</div>')+
 tile('claro','mod_boletos_claro','Boletos','Buscar y reimprimir')+'</div>'+
 f'<div class="fila"><img src="../img/mod_recibo_claro.webp"><div><h3>Impresora</h3><p>Lista por Wi-Fi</p></div><b class="ok">Probar</b></div>'+
 f'<div class="fila"><img src="../img/mod_chat_claro.webp"><div><h3>Mensajes</h3><p>Supervisión: llega cambio a las 14:00</p></div><b class="num">1</b></div>',
 bar([('casa','Inicio',0),('bol','Vender',0),('scan','Boletos',0),('caja','Caja',0),('ajuste','Ajustes',0)],0),alto=230)

acc=tel('foto_llegar.webp',cabeza('Puerta Norte','Feria de Puebla 2027','JR'),
 '<div class="bento">'+
 '<div class="t escan"><svg class="mira" viewBox="0 0 120 120" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"><path d="M10 36V20a10 10 0 0 1 10-10h16M84 10h16a10 10 0 0 1 10 10v16M110 84v16a10 10 0 0 1-10 10H84M36 110H20a10 10 0 0 1-10-10V84"/><path d="M22 60h76" stroke="#7CF5C4" stroke-width="4"/></svg><div class="tx"><h3>Escanear</h3><p>Abre la cámara al instante</p></div></div>'+
 tile('negro ancha','','6,240 adentro','De 10,000 lugares, 62% lleno','<div class="aro"><svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="32" stroke="#ffffff22" stroke-width="9" fill="none"/><circle cx="40" cy="40" r="32" stroke="url(#g)" stroke-width="9" fill="none" stroke-linecap="round" stroke-dasharray="125 300" transform="rotate(-90 40 40)"/></svg><i>62%</i></div>')+'</div>'+
 grid([('eq_mod_llegar','Zonas',0),('eq_mod_reportes','Actividad',0),('mod_chat_claro','Mensajes',1),('mod_buscar_claro','Buscar boleto',0)])+
 f'<div class="fila"><img src="../img/eq_mod_escudo.webp"><div><h3>Sin señal también lee</h3><p>Lista guardada a las 9:32</p></div></div>',
 bar([('casa','Inicio',0),('scan','Escanear',0),('gente','Aforo',0),('act','Actividad',0),('ajuste','Ajustes',0)],0),alto=190)

com=tel('foto_palenque.webp',cabeza('Hola, Ana','','A')+busca('Evento, artista o lugar'),
 '<div class="pase"><div class="pi"><p>Tu próximo evento</p><h2>Palenque de la Feria</h2><div class="pd"><span><i>Día</i>Sáb 1 may</span><span><i>Hora</i>21:00</span><span><i>Lugar</i>B 14</span></div></div><div class="pc"><i></i><i></i><img src="../img/mod_boletos_claro.webp"><span>Abrir</span></div></div>'+
 '<div class="bento">'+
 tile('foto','','Guardados','3 eventos','','background-image:linear-gradient(180deg,#0002 20%,#000c),url(../img/concierto-1.webp)')+
 tile('claro','mod_regalo_claro','Tengo un código','Recibe un boleto')+'</div>'+
 cab('Todo lo tuyo')+grid([('mod_comprar_claro','Boletos',0),('mod_enviar_claro','Enviar boleto',0),('mod_llegar_claro','Cómo llegar',0),('mod_asistente_claro','Asistente',0),('mod_recuperar_claro','Recuperar',0),('mod_avisos_claro','Avisos',0),('mod_recibo_claro','Compras',0),('mod_preguntas_claro','Ayuda',0)]),
 bar([('casa','Inicio',0),('lupa','Buscar',0),('bol','Boletos',0),('cora','Guardados',0),('user','Cuenta',0)],0),alto=230)

css='''*{margin:0;box-sizing:border-box;font-family:Inter;font-style:normal}body{background:#e4e7ec;width:1000px;padding:56px 60px 70px;color:#0b0c0e}
.top h1{font:800 54px/1.02 "Inter Display";letter-spacing:-2px;text-wrap:balance}.top p{font-size:21px;color:#4b525d;margin:14px 0 44px;line-height:1.45}
.g{}.malla{display:grid;grid-template-columns:390px 390px;gap:52px 88px;justify-content:center}.et h5{font:750 25px "Inter Display";letter-spacing:-.6px}.et>p{color:#4b525d;font-size:16px;margin:3px 0 16px}
.tel{--f:#fff;--t:#0b0c0e;--m:#565d68;--s:#f0f1f4;--b:#e4e7eb;position:relative;width:390px;height:844px;border-radius:52px;overflow:hidden;background:var(--f);color:var(--t);box-shadow:0 0 0 9px #0a0b0d,0 40px 70px -20px #0f1a3340}
.osc{--f:#0a0b0d;--t:#f5f6f7;--m:#a5aab3;--s:#1c1e22;--b:#25282d}
.fo{position:absolute;inset:0 0 auto;background-size:cover;background-position:50% 30%}.velo{position:absolute;inset:0 0 auto;background:linear-gradient(180deg,#0009,#0006 45%,#000a)}
.hora{position:absolute;top:17px;left:36px;right:30px;display:flex;justify-content:space-between;color:#fff;font-size:15px;z-index:3}
.cz{position:relative;padding:58px 18px 18px;display:flex;flex-direction:column;justify-content:space-between;color:#fff}
.tt{display:flex;justify-content:space-between;align-items:flex-start}.tt h1{font:780 34px/1.05 "Inter Display";letter-spacing:-1.1px}.tt p{font-size:15px;opacity:.92;margin-top:4px}
.av,.vid{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:14px;background:#0009;backdrop-filter:blur(14px)}.av{background:linear-gradient(135deg,#f7f8fa,#b9c0ca 55%,#eef0f3);color:#07080a}
.bus{display:flex;gap:10px;align-items:center;height:50px;border-radius:25px;padding:0 17px;background:#ffffff2e;backdrop-filter:blur(22px) saturate(1.5);font-size:15.500px;box-shadow:inset 0 0 0 1px #ffffff40}
.hoja{position:relative;background:var(--f);border-radius:28px 28px 0 0;padding:20px 16px;height:660px}
.cab{display:flex;justify-content:space-between;align-items:baseline;margin:0 2px 11px}.bento+.cab{margin-top:18px}.cab h2{font:750 20px "Inter Display";letter-spacing:-.5px}.cab span{font-size:15px;font-weight:600;color:#1d4ed8}.osc .cab span{color:#8ab0ff}
.bento{display:grid;grid-template-columns:1fr 1fr;gap:10px}.t{position:relative;border-radius:24px;overflow:hidden;min-height:126px;padding:15px;display:flex;flex-direction:column;justify-content:flex-end;color:#fff;background-size:cover;background-position:center}
.t h3,.fila h3{font:700 17px/1.15 "Inter Display";letter-spacing:-.3px}.t p,.fila p{font-size:13px;line-height:1.3;opacity:.92;margin-top:3px}
.alta{grid-row:span 2}.ancha{grid-column:span 2;min-height:104px}.negro{background:radial-gradient(120% 130% at 100% 0,#2b3140,#0b0c0e 58%)}.osc .negro{box-shadow:inset 0 0 0 1px #2c3037}
.cta{background:radial-gradient(90% 120% at 0 0,#16a35f,transparent 62%),radial-gradient(110% 130% at 100% 100%,#2f62f5,transparent 66%),#0b6b7a}
.claro{background:var(--s);color:var(--t)}.claro p{color:var(--m);opacity:1}.t .g{position:absolute;right:-9px;top:-9px;width:74px;transform:rotate(8deg);filter:drop-shadow(0 8px 12px #0003)}
.gde{min-height:150px}.gde .g{width:142px;right:12px;top:8px;transform:rotate(7deg)}.gde h3{font-size:30px;letter-spacing:-1px}.gde p{font-size:14.500px;max-width:190px}.fl{position:absolute;left:15px;top:15px;width:40px;height:40px;border-radius:50%;background:#fff;color:#07080a;display:grid;place-items:center}
.n{position:absolute;left:14px;bottom:88px;font:850 76px/1 "Inter Display";letter-spacing:-5px}.bs{position:absolute;left:15px;right:15px;top:16px;height:42px;display:flex;gap:4px;align-items:flex-end}.bs u{flex:1;background:#fff;border-radius:3px;opacity:.4}.bs u:nth-child(9){opacity:1}
.seg{position:absolute;left:15px;right:15px;top:20px;height:10px;display:flex;gap:4px}.seg u{border-radius:5px}.cif{position:absolute;top:15px;left:15px;font:800 30px "Inter Display";letter-spacing:-1.2px}
.aro{position:absolute;right:16px;top:14px;width:76px;height:76px}.aro i{position:absolute;inset:0;display:grid;place-items:center;font-weight:750;font-size:16px}.negro.ancha h3{font-size:22px}.negro.ancha .tx{max-width:230px}
.rej{display:grid;grid-template-columns:repeat(4,1fr);gap:12px 4px}.bento+.rej{margin:18px 0 14px}.lz{text-align:center;font-size:12px;font-weight:600;line-height:1.2}.ico{position:relative;width:58px;margin:0 auto 5px}.ico img{width:58px;display:block;filter:drop-shadow(0 6px 8px #0b1a3326)}
.ico em,.num{background:#d92d3a;color:#fff;font-size:12px;font-weight:750;min-width:22px;height:22px;border-radius:11px;display:grid;place-items:center;padding:0 6px}.ico em{position:absolute;right:-6px;top:-5px;box-shadow:0 0 0 2.500px var(--f)}
.fila{display:flex;align-items:center;gap:13px;padding:11px 2px;border-bottom:1px solid var(--b)}.bento+.fila{margin-top:10px}.fila:last-child{border:0}.fila img{width:48px}.fila div{flex:1}.fila p{color:var(--m);opacity:1}.ok{font-size:14px;color:#0b7a4b;background:#e3f5ec;border-radius:16px;padding:8px 14px}
.desv{position:absolute;bottom:0;left:0;right:0;height:104px;background:linear-gradient(transparent,var(--f) 78%)}
.barra{position:absolute;left:14px;right:14px;bottom:18px;height:66px;border-radius:33px;background:var(--f);display:flex;padding:6px;box-shadow:0 14px 34px #0b1a3338,inset 0 0 0 1px var(--b)}.osc .barra{background:#17191d}
.tab{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-size:10.500px;font-weight:600;color:var(--m);border-radius:28px}.tab i{position:relative;height:22px}.pt{position:absolute;right:-5px;top:-2px;width:9px;height:9px;border-radius:50%;background:#d92d3a}
.tab.s{color:#07080a;background:linear-gradient(135deg,#f4f5f8,#c3c9d2 52%,#eceef2);box-shadow:inset 0 0 0 1px #fff8}
.cu{display:flex;align-items:flex-end;gap:13px}.cu b{font:850 84px/.82 "Inter Display";letter-spacing:-6px}.cu h4{font:700 18px/1.15 "Inter Display"}.cu p{font-size:14.500px;margin-top:3px}
.escan{grid-column:span 2;min-height:206px;background:radial-gradient(80% 90% at 80% 20%,#19c3a5,transparent 70%),linear-gradient(140deg,#0c5b66,#062a3a)}.escan h3{font-size:32px;letter-spacing:-1px}.escan p{font-size:15px}.mira{position:absolute;right:26px;top:26px;width:122px}
.pase{display:flex;border-radius:24px;color:#fff;background:radial-gradient(90% 140% at 0 0,#c2317a,transparent 60%),radial-gradient(90% 140% at 100% 100%,#f08a24,transparent 60%),#4a1b6d;margin-bottom:10px;height:148px}.pi{flex:1;padding:16px;display:flex;flex-direction:column}.pi>p{font-size:13px}.pi h2{font:750 21px/1.1 "Inter Display";letter-spacing:-.5px;margin-top:3px}.pd{display:flex;gap:16px;margin-top:auto;font-weight:700;font-size:15px}.pd i{display:block;font-size:12px;font-weight:500;opacity:.9}
.pc{width:98px;border-left:2px dashed #ffffff70;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;font-weight:700;font-size:14px}.pc img{width:58px}.pc i{position:absolute;left:-10px;width:18px;height:18px;border-radius:50%;background:var(--f)}.pc i:first-child{top:-9px}.pc i:nth-child(2){bottom:-9px}'''
et=lambda t,s,x:f'<div class="et"><h5>{t}</h5><p>{s}</p>{x}</div>'
h=f'''<meta charset=utf8><style>{css}</style><svg width=0 height=0 style="position:absolute"><defs><linearGradient id=g><stop stop-color="#2ee59d"/><stop offset=1 stop-color="#4f86ff"/></linearGradient></defs></svg><div class="top"><h1>Módulos según quién entra</h1><p>Cada perfil abre con lo que hace todos los días y solo ve lo que le toca. Los números son de ejemplo.</p></div><div class="malla">
{et("Administración","Todos los clientes, con buscador",plat(0))}{et("Organizador","Su evento y nada más",org)}{et("Taquilla","Vender, caja, boletos e impresora",taq)}{et("Acceso","La cámara primero",acc)}{et("Comprador","Su boleto a un toque",com)}{et("En oscuro","La misma pantalla de noche",plat(1))}</div>'''
open('/tmp/maq/src/m.html','w').write(h)
