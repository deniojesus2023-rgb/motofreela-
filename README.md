# MotoFreela

Plataforma que conecta pessoas e comércios a motoboys freelancers: entregas avulsas (Express), entregas para empresas (sob demanda, recorrentes e agendadas) e contratação por turno. Lançamento em Mateus Leme (MG).

> Especificação completa: [`docs/PROMPT-MESTRE-CLAUDE-CODE.md`](docs/PROMPT-MESTRE-CLAUDE-CODE.md).
> Fonte da verdade visual: as telas em [`design/`](design/) (abra os `.dc.html` no navegador).

## Estrutura

```
motofreela/
├── apps/
│   ├── cliente/        Expo + Expo Router + NativeWind — app do Cliente (PF e Empresa)
│   ├── motoboy/        Expo — "MotoFreela Parceiro", modo claro/escuro
│   └── admin/          Next.js 15 (App Router) + Tailwind + componentes estilo shadcn/ui
├── packages/
│   ├── core/           preço, máquina de estados do pedido, validadores, formatação (Vitest)
│   ├── ui/             tokens, preset Tailwind, tema e componentes React Native
│   ├── db/             cliente Supabase, migrations e tipos (Etapa 2)
│   └── config/         tsconfig e ESLint compartilhados
├── design/             telas de referência (.dc.html)
├── logo/               SVGs finais da marca
└── docs/               prompt mestre e pacote original
```

## Setup local

Requisitos: Node 20+ e pnpm 10 (`corepack enable`).

```bash
pnpm i
```

```bash
cp .env.example .env
```

```bash
pnpm dev:cliente   # Expo (abra no Expo Go ou pressione w para web)
```

```bash
pnpm dev:motoboy
```

```bash
pnpm dev:admin     # http://localhost:3000
```

A partir da Etapa 2, suba o Supabase local antes (`supabase start`).

### Verificações

```bash
pnpm test && pnpm typecheck && pnpm lint
```

## Design system (Etapa 1)

- **Tokens** em `packages/ui/src/tokens.ts`: cores (claro e escuro), raios, tipografia, tamanhos, a sombra única da barra inferior.
- **Preset Tailwind** (`@motofreela/ui/tailwind-preset`) usado pelo admin e pelo NativeWind dos apps; cores semânticas por variável CSS (`--mf-*`) para o modo escuro.
- **Componentes nativos** (`@motofreela/ui/native`): `Text`/`SectionLabel`, `Icon` (Lucide, traço 1,6), `Button`, `IconButton`, `Input`, `Switch`, `Segmented`, `Chip`, `Badge`, `Card`, `ListGroup`/`ListItem`, `BottomSheet`, `Modal`, `TabBar` (padrão 2a), `Skeleton`, `EmptyState`, `Logo`, `Screen`/`Header`.
- **Prévia** (no lugar do Storybook): rota `/preview` em cada app e no admin.
- Fontes: Plus Jakarta Sans (títulos e números) e Inter (texto), via `@expo-google-fonts` e `next/font`.

## Regras já implementadas em `packages/core`

- `quoteExpress`: `frete = max(mínimo, base + km × por_km + taxa_tamanho) × noturno`; `total = frete + taxa de serviço`. Reproduz o exemplo da tela (3,2 km, médio = R$ 15,26).
- `quoteShift`: valor do profissional + horas adicionais + combustível + taxa por entrega + taxa da plataforma (8%).
- Máquina de estados do pedido com atores, motivo obrigatório para cancelar e código de segurança obrigatório para concluir.
- Validação de CPF, CNPJ, telefone (E.164), placa; formatação BRL, datas (America/Sao_Paulo), código `MF-#####`.

## Segurança

Nenhum pagamento, mensagem ou contratação real acontece até haver chaves de produção e `PAYMENTS_LIVE=true` / `WHATSAPP_LIVE=true`. Chaves de servidor (Maps, Supabase service role, gateways) só vivem em Edge Functions, nunca nos apps.
