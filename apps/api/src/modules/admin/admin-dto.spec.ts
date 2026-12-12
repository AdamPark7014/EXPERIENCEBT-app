import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePlatformClientDto, UpdatePlatformClientDto } from './dto/admin.dto';

const OPTS = { whitelist: true, forbidNonWhitelisted: true };

describe('CreatePlatformClientDto', () => {
  it('acepta lo que manda el alta de eventos del panel', async () => {
    const dto = plainToInstance(CreatePlatformClientDto, {
      name: 'Feria de Puebla 2027',
      slug: 'feriapuebla',
      email: 'promotor@feria.mx',
      country: 'MX',
      rootDomain: 'experiencebt.com.mx',
      primaryColor: '#1a0b3b',
      secondaryColor: '#ffffff',
      accentColor: '#ffb400',
      wordmark: 'FERIA DE PUEBLA',
      supportEmail: 'contacto@feria.mx',
      adminSubtitle: 'Panel del promotor',
      heroMode: 'immersive',
      createEventShell: true,
      createVenue: true,
      createCashierStubs: true,
      invite: { email: 'promotor@feria.mx', firstName: 'Ana', lastName: 'Pérez' },
      description: 'La fiesta más grande de Puebla',
    });
    expect(await validate(dto, OPTS)).toEqual([]);
  });

  it('sigue rechazando campos desconocidos y colores inválidos', async () => {
    const dto = plainToInstance(CreatePlatformClientDto, {
      name: 'X evento', slug: 'xevento', email: 'a@b.mx', primaryColor: 'rojo', hacker: true,
    });
    const props = (await validate(dto, OPTS)).map((e) => e.property).sort();
    expect(props).toEqual(['hacker', 'primaryColor']);
  });

  it('valida la invitación anidada', async () => {
    const dto = plainToInstance(CreatePlatformClientDto, {
      name: 'X evento', slug: 'xevento', email: 'a@b.mx', invite: { email: 'no-es-correo' },
    });
    expect((await validate(dto, OPTS)).map((e) => e.property)).toEqual(['invite']);
  });
});

describe('UpdatePlatformClientDto', () => {
  it('permite cambiar nombre y colores', async () => {
    const dto = plainToInstance(UpdatePlatformClientDto, { name: 'Feria 2027', accentColor: '#ffb400' });
    expect(await validate(dto, OPTS)).toEqual([]);
  });
});
