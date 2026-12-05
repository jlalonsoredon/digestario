# Digestario

Diario de alimentos y molestias digestivas para Android. Ayuda a ver **posibles asociaciones**
entre lo que se come y el malestar, para comentarlas con un médico o dietista.

> **Aviso:** Digestario no diagnostica, no trata ni recomienda dietas. Las asociaciones que
> muestra son orientativas y no indican causa. Consulta siempre a un profesional sanitario.
> No retires el gluten de tu dieta antes de las pruebas de celiaquía sin consultar al médico.

## Estado

En fase de especificación. Todavía no hay código de la app.

- **Fase actual:** uso personal y portfolio.
- **Objetivo posterior:** publicación en Google Play.
- **Plataforma de la v1:** solo Android.

## Privacidad

- **Local-first:** los datos se guardan solo en el dispositivo. Sin cuentas, servidor ni
  sincronización.
- **Cifrado:** base de datos cifrada con SQLCipher; la clave se genera en el dispositivo y se
  guarda en el almacenamiento seguro del sistema.
- **Sin terceros:** sin publicidad, analítica ni envío automático de informes de error.
- **Red mínima:** la única conexión externa es la consulta a Open Food Facts, que envía solo
  el código de barras escaneado.
- **Control total:** el usuario puede exportar y borrar todos sus datos.
- **Sin copias en la nube sin cifrar:** la base de datos queda fuera de la copia automática
  de Android.

## Funciones previstas

1. Registro manual de comidas y síntomas, con almacenamiento cifrado y borrado completo de
   todos los datos.
2. Escaneo de códigos de barras.
3. Recetas con ingredientes.
4. Análisis de posibles asociaciones, mostrando siempre los recuentos.
5. Informe PDF y exportación.

## Tecnología

- React Native + Expo, TypeScript en modo estricto.
- `expo-sqlite` con SQLCipher, `expo-secure-store`, `expo-camera` y, de forma opcional,
  `expo-local-authentication`.
- Requiere una compilación de desarrollo propia: SQLCipher no funciona en Expo Go.

## Desarrollo

El proyecto sigue Spec-Driven Development con [Spec Kit](https://github.com/github/spec-kit)
y TDD: las pruebas se escriben antes que el código y no se modifican para hacerlas pasar.

- Principios del proyecto: [`.specify/memory/constitution.md`](.specify/memory/constitution.md)
- Guía para el asistente de desarrollo: [`CLAUDE.md`](CLAUDE.md)

Flujo por función: especificar → planificar → tareas → implementar.

Nunca se usan datos de salud reales en el código, las pruebas, las capturas ni los logs;
solo datos ficticios.

## Fuentes de datos

Datos de productos de [Open Food Facts](https://world.openfoodfacts.org/), disponibles bajo la
[Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/).

## Licencia

Pendiente de decidir.
