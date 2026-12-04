# FITGENIX

Membresías mensuales de fitness para Estados Unidos (USD). Dos formas de cobrar, según `PAYMENTS_MODE`:

- **`manual` (por defecto, la actual):** el cliente paga por **Zelle** u otro medio fuera de la app, avisa que pagó y un administrador lo confirma. Ver [Pagos manuales](#pagos-manuales-zelle).
- **`stripe`:** suscripción con tarjeta de crédito o débito y renovación automática a través de **Stripe Billing** (todo lo que sigue sobre Stripe).

Stack: Next.js 15 (App Router) + Supabase (Auth, Postgres con Row Level Security) + Stripe (Checkout, Billing, Customer Portal, Tax).

## Planes

| Plan | Precio | Llave |
| --- | --- | --- |
| FITGENIX STARTER | $19.99 USD / mes | `starter` |
| FITGENIX PRO (recomendado) | $39.99 USD / mes | `pro` |
| FITGENIX ELITE | $69.99 USD / mes | `elite` |

Nombre, beneficios, funciones incluidas y precio se editan en **Admin › Planes y precios**. Al guardar se sincronizan con Stripe: un producto por plan y un precio mensual con `lookup_key` `fitgenix_<plan>_monthly`. Como los precios de Stripe no se pueden modificar, un cambio de monto crea un precio nuevo y archiva el anterior; los suscriptores actuales conservan su precio.

## Pagos manuales (Zelle)

```
SUBSCRIBE NOW → (registro/login) → /subscribe/<plan>
  → ve tus datos de Zelle y el monto → paga en su banco
  → "YA ENVIÉ MI PAGO" con el nombre del remitente o el número de confirmación  ← esto NO da acceso
  → Admin › Pagos manuales: revisas en tu banco y pulsas "Confirmar pago y activar"
      → la base de datos registra el periodo pagado (1 a 12 meses) y calcula el acceso
      → aviso al cliente en la app (+ correo si está configurado)
```

- Sin cobros automáticos: cada pago da acceso por los meses registrados. Si el cliente paga antes de vencer, los meses se suman al final del periodo vigente; si sube de plan, el nuevo empieza ese día y gana el plan más alto.
- El cliente ve un aviso 5 días antes de vencer y al vencer. En Admin › Pagos manuales ves quién vence en 7 días y quién venció en los últimos 30.
- Desde la ficha del cliente registras pagos recibidos sin aviso (o una cortesía con monto 0) y anulas un periodo registrado por error. Todo queda en el Registro.
- Solo un administrador puede conceder acceso: la función `grant_manual_membership` solo la ejecuta el servidor y vuelve a verificar que quien confirma sea admin. Los clientes no pueden escribir esas tablas (RLS + `revoke`).
- Configura una vez tus datos de Zelle (a nombre de, correo o teléfono, instrucciones) en **Admin › Pagos manuales**.
- Vencer o anular nunca borra la cuenta, las fotos ni el historial.

Para pasar a tarjeta más adelante: configura Stripe (abajo), pon `PAYMENTS_MODE=stripe` y vuelve a publicar. Las membresías manuales vigentes se respetan hasta su fecha.

## Cómo se concede el acceso (modo `stripe`)

```
SUBSCRIBE NOW → (registro/login) → /subscribe/<plan> (resumen + aceptación del cobro recurrente)
  → Stripe Checkout (tarjeta, dirección de facturación, impuestos)          ← la tarjeta nunca toca FITGENIX
  → Stripe cobra → webhook firmado → /api/stripe/webhook
      1. verifica la firma (STRIPE_WEBHOOK_SECRET) y que el modo test/live coincida
      2. idempotencia: cada evt_ se registra una vez en stripe_events
      3. verifica la identidad: el customer de Stripe pertenece al usuario (billing_customers)
      4. relee la suscripción desde la API de Stripe (no confía en el orden de los eventos)
      5. guarda customer, suscripción, plan, estado, periodo y tarjeta (marca/últimos 4)
      6. la base de datos calcula el acceso (membership_for / has_feature)
      7. aviso de bienvenida en la app (+ correo si está configurado)
```

La página de éxito **no** activa nada: solo muestra "confirmando tu pago" hasta que el webhook escribe el estado. Ningún parámetro de URL ni mensaje del navegador concede acceso, y los usuarios no tienen permiso de escritura sobre ninguna tabla de facturación (RLS + `revoke`).

### Estados

| Estado de Stripe | Acceso premium |
| --- | --- |
| `active`, `trialing` | Sí, mientras el periodo esté vigente. La cancelación programada mantiene `active` hasta el fin del ciclo. |
| `past_due` | Sí, solo dentro del **periodo de gracia** (configurable en Admin, 7 días por defecto, desde el primer fallo). |
| `incomplete`, `incomplete_expired`, `unpaid`, `canceled`, `paused` | No. |
| Suspendido por un admin | No (sin tocar Stripe ni borrar datos). |

Cancelar nunca borra la cuenta, las fotos ni el historial.

### Eventos que procesa el webhook

`checkout.session.completed`, `customer.subscription.created|updated|deleted|paused|resumed`, `customer.updated`, `invoice.paid`, `invoice.payment_failed`, `invoice.upcoming`, `invoice.finalized|voided|marked_uncollectible`, `charge.succeeded|failed|refunded|updated`.

## MY MEMBERSHIP (`/dashboard/membership`)

Plan, precio, estado, inicio, próxima renovación, tarjeta (marca y últimos 4) e historial de pagos. Los botones UPDATE PAYMENT METHOD, CHANGE PLAN, CANCEL SUBSCRIPTION y VIEW INVOICES abren el **portal de clientes de Stripe** directamente en el paso correspondiente.

## SUBSCRIPTION MANAGEMENT (`/admin`)

MRR, ingresos del mes (bruto, reembolsos, comisiones de Stripe y neto, a partir de los cargos reales y su *balance transaction*), suscripciones activas y canceladas, nuevos clientes, pagos exitosos y fallidos, clientes con pagos pendientes. Búsqueda paginada de clientes; ficha con membresía, pagos, facturas e historial; cambio de plan con prorrateo, cancelación (al final del ciclo o inmediata), suspensión del acceso. Todas las acciones exigen un motivo y quedan en `admin_audit_log` (Admin › Registro), junto con los webhooks que fallaron.

## Progreso del cliente (`/dashboard/progreso`)

Pestaña **Progreso** en el menú del cliente:

- **Peso y medidas** (libras y pulgadas): peso, cintura, cadera, pecho, brazo y muslo, un registro por día (guardar otra vez el mismo día lo corrige). Gráfica con el cambio desde el primer registro e historial. Función `progress` (todos los planes).
- **Fotos de progreso**: frente, lado y espalda; comparar "antes y después" por fecha. Se reducen en el teléfono (1600 px, JPG) y se guardan en el bucket **privado** `progress-photos`, en la carpeta del cliente; se ven con enlaces firmados de 1 hora. Solo el cliente y el coach pueden verlas. Función `progress_photos` (PRO y ELITE).
- **Entrenamientos completados**: botón **Marcar como hecho** en cada día de la Rutina (con la fecha del teléfono; tocar otra vez lo desmarca). Progreso muestra la semana actual contra los días de la rutina, la racha y las últimas 8 semanas. Función `workouts`.

El coach ve todo en **Admin › Clientes › Progreso** (solo lectura). Las reglas están en la base de datos (RLS en `body_logs`, `progress_photos`, `workout_logs` y `storage.objects`): cada cliente escribe solo lo suyo y solo si su plan incluye la función. Si la membresía vence, el historial y las fotos se conservan y se pueden ver y borrar.

## Avisos y correos

Se crean avisos en la app (una sola vez por evento) para: suscripción confirmada, pago confirmado, renovación próxima (`invoice.upcoming`), pago fallido, tarjeta actualizada, cancelación programada o terminada, y cambio de membresía. Si configuras `RESEND_API_KEY` y `EMAIL_FROM`, también se envían por correo. Stripe puede enviar además sus propios recibos y avisos (ver configuración).

## Puesta en marcha

### Con pagos manuales (Zelle)

1. **Supabase:** crea un proyecto y aplica `supabase/migrations/` en orden. En Authentication › URL Configuration pon tu dominio como *Site URL* y agrega `https://TU_DOMINIO/auth/callback` a *Redirect URLs*.
2. **Variables:** copia `.env.example` a `.env.local`; con `PAYMENTS_MODE=manual` no necesitas las de Stripe.
3. `npm install` y `npm run dev`. Regístrate y hazte administrador (paso 4 de abajo).
4. Entra a **Admin › Pagos manuales** y guarda tus datos de Zelle.
5. Con otra cuenta elige un plan, avisa un pago de prueba y confírmalo desde Admin: el plan se activa.

### Con Stripe (modo de prueba)

1. **Supabase:** crea un proyecto, aplica `supabase/migrations/` en orden (SQL Editor o `supabase db push`). En Authentication › URL Configuration pon tu dominio como *Site URL* y agrega `https://TU_DOMINIO/auth/callback` a *Redirect URLs*.
2. **Variables:** copia `.env.example` a `.env.local`, pon `PAYMENTS_MODE=stripe` y completa las claves de **prueba** (`sk_test_…`).
3. `npm install` y `npm run dev`.
4. Regístrate en `/registro` y conviértete en administrador desde el SQL Editor:
   ```sql
   update public.profiles set role = 'admin' where email = 'TU_CORREO';
   ```
5. Entra a **Admin › Planes y precios › Sincronizar todo con Stripe**. Esto crea los 3 productos, sus precios y la configuración del portal de clientes.
6. **Webhook local:** `stripe listen --forward-to localhost:3000/api/stripe/webhook` y copia el `whsec_…` que imprime en `STRIPE_WEBHOOK_SECRET`.
7. Suscríbete con otra cuenta usando la tarjeta de prueba `4242 4242 4242 4242` (cualquier fecha futura y CVC). Para probar un fallo de renovación usa `4000 0000 0000 0341`.

### Configuración en el Dashboard de Stripe

- **Developers › Webhooks:** endpoint `https://TU_DOMINIO/api/stripe/webhook` con los eventos listados arriba. Copia el *Signing secret*.
- **Billing › Revenue recovery:** activa Smart Retries y decide qué pasa al agotar los reintentos (recomendado: marcar la suscripción como `unpaid` o cancelarla).
- **Billing › Subscriptions and emails:** activa los correos de Stripe para recibos, pagos fallidos y tarjetas por vencer, y el aviso de renovación (dispara `invoice.upcoming`, por defecto 7 días antes).
- **Settings › Business › Public details:** nombre comercial, correo de soporte y URL de Términos y Privacidad (necesaria si activas `STRIPE_REQUIRE_TERMS=true`).
- **Tax:** registra las jurisdicciones donde tienes obligación de cobrar *sales tax* y luego activa `STRIPE_AUTOMATIC_TAX=true`. Los precios se crean con `tax_behavior: exclusive` (el impuesto se suma) y los productos con el código fiscal `txcd_10000000`; confírmalo con tu contador.

## Pasar a producción

Repite los pasos de Stripe en modo **live**, cambia a `sk_live_…` y el `whsec_…` del endpoint live, y vuelve a pulsar "Sincronizar todo con Stripe" (los IDs de test y live son distintos). El webhook rechaza eventos cuyo modo no coincide con la clave.

## Pruebas

```bash
npm test          # reglas de acceso, gracia, cambios de suscripción, ingresos y validación de planes
npm run test:db   # aplica las migraciones en un Postgres 16 local y prueba RLS, estados, pagos manuales y métricas
npm run typecheck
npm run build
```

## Escala

Las métricas se calculan en una sola función SQL con índices; la lista de clientes se pagina en el servidor; el webhook es idempotente y tolera eventos repetidos o desordenados.
