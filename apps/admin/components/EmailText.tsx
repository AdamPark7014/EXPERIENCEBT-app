import { Fragment } from 'react';

/**
 * Un correo que nunca se corta con «…»: si no cabe, baja de renglón en la @ o en un punto del dominio
 * (contacto@ / empresa.com.mx), no a media palabra.
 */
export function EmailText({ value }: { value: string }) {
  const at = value.indexOf('@');
  if (at < 0) return <>{value}</>;
  const local = value.slice(0, at);
  const parts = value.slice(at + 1).split('.');
  return (
    <>
      {local}
      <wbr />@
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <>
              <wbr />.
            </>
          ) : null}
          {p}
        </Fragment>
      ))}
    </>
  );
}
