exec(open('maqueta-8.py').read().split('for o in (0,1): open')[0])
def cta(nom,puesto,nums,mods,boton,abajo,k=1):
  ns=''.join(f'<div><div class=m>{a}</div><div style="font-size:13px;font-weight:500">{b}</div></div>' for a,b in nums)
  ms=''.join(f'<div style="text-align:center;font-size:13px;font-weight:600;flex:1">{ic(i,0,54)}<br>{n}</div>' for i,n in mods)
  ls=''.join(f'<div class="li fx">{ic(i,0)}<div class=g><div class=r>{a}</div><div class=n>{b}</div></div><span class=ch>›</span></div>' for i,a,b in abajo)
  cab='class=cro' if k else 'class=c'
  return f'''<div class=t style="height:530px"><div class=p><div class=st>9:41</div><div class=big style="margin-bottom:16px">Tu cuenta</div><div {cab} style="border-radius:26px;padding:18px;margin-bottom:14px"><div class=fx><div class=g><div class=m>{nom}</div><div style="font-size:14px;font-weight:500">{puesto}</div></div></div><div class="fx sb" style="margin-top:16px">{ns}</div></div>
<div class=c style="padding:16px 14px;margin-bottom:14px"><div class="fx sb">{ms}</div><div class=btn style="margin-top:16px">{boton}</div></div><div class=c>{ls}</div></div></div>'''
pers=[('boletos','Mis boletos personales','Los que compras para ti')]
P=[('Comprador','Solo lo suyo. Nada de trabajo.',cta('Ana Prueba','ana@ejemplo.com',[('2','Próximos'),('5','Vividos'),('1','Por aceptar')],[('boletos','Boletos'),('regalo','Enviar'),('recuperar','Recuperar'),('avisos','Avisos')],'Ver mis boletos',[('escudo','Privacidad y sesión','Tus datos y contraseña')],0)),
('Organizador (el cliente)','Consulta solo sus eventos. No cambia precios ni recinto.',cta('Feria de Prueba','Organizador',[('1','Evento'),('312','Boletos hoy'),('$15,600','Venta de hoy')],[('eventos','Mi evento'),('recibo','Órdenes'),('pago','Pagos'),('calendario','Fechas')],'Abrir mi panel',pers)),
('Encargado del recinto','Su recinto, aforo y puertas. No ve dinero.',cta('Luis Prueba','Encargado del recinto',[('1','Recinto'),('4','Puertas'),('1,840','Adentro')],[('mapa3d','Recinto'),('equipo','Aforo'),('escudo','Puertas'),('calendario','Fechas')],'Ver el recinto',pers)),
('Taquilla','Vende y hace su corte. No ve ventas de otros.',cta('Caja 2','Taquilla · Feria de Prueba',[('46','Boletos'),('$2,300','En caja'),('4 h','Turno')],[('taquilla','Vender'),('buscar','Buscar'),('recibo','Mi corte')],'Empezar a vender',pers)),
('Acceso','Solo escanea en su puerta. No ve dinero ni compradores.',cta('Puerta Norte','Acceso · Feria de Prueba',[('820','Entraron'),('3','Rechazados')],[('escudo','Escanear'),('equipo','Aforo')],'Escanear boletos',pers)),
('Administración de ExperienceBT','Todos los clientes y eventos.',cta('Persona de Prueba','Administración de ExperienceBT',[('4','Eventos'),('312','Boletos hoy'),('$48,600','Venta de hoy')],[('eventos','Eventos'),('equipo','Clientes'),('recibo','Órdenes'),('escudo','Accesos')],'Abrir la app del equipo',pers))]
h=css+'<h1>Cada cuenta ve lo suyo</h1><div class=cols style="row-gap:44px">'+''.join(f'<div><div class=cap>{a}</div><div class=sub>{b}</div>{c}</div>' for a,b,c in P)+'</div>'
open('r.html','w').write(h)
