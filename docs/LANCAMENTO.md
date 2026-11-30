# MotoFreela · checklist de lançamento

Tudo funciona hoje em modo de teste (pagamento, WhatsApp e mapas simulados). Para ir ao ar de verdade, siga esta lista na ordem.

## 1. Banco e segurança (Supabase)

- [x] Banco de produção: o `motofreela-dev` foi limpo e virou produção no plano grátis (sem seed, simulação desligada).
- [ ] Cadastrar os secrets do backup no GitHub (`SUPABASE_DB_URL` e `BACKUP_PASSPHRASE`).
- [ ] Trocar o e-mail do admin para um e-mail real da empresa.
- [ ] Ligar o **Custom Access Token Hook** (`public.custom_access_token_hook`) em Authentication → Hooks.
- [x] Motoboy simulado desligado (banco e apps).
- [ ] Em `private.settings`, ajustar `functions_url` para a URL do projeto de produção.
- [ ] Criar a conta do super-admin (Authentication → Users) e marcar `profiles.role = 'admin'`, `admin_role = 'super_admin'`. O TOTP é pedido no primeiro acesso ao painel.
- [ ] Revisar os avisos do Security Advisor.
- [x] Backup semanal criptografado pelo GitHub Actions (plano grátis) e rotina que evita a pausa.

## 2. Integrações (secrets das Edge Functions)

Configurar em Project Settings → Edge Functions → Secrets. Cada integração só liga com a flag `*_LIVE=true` **e** as chaves.

| Integração | Secrets | Observação |
| --- | --- | --- |
| SMS do login | `SMS_LIVE=true`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGE_SERVICE_SID` | Sem isso a tela mostra o código de teste |
| Google Maps | `MAPS_LIVE=true`, `GOOGLE_MAPS_KEY` | Routes API + Places API (New). A distância real entra no preço |
| Mercado Pago (Pix) | `PAYMENTS_LIVE=true`, `MP_ACCESS_TOKEN` | Também ligar `payments_live` no Painel → Configurações. Webhook: `https://<projeto>.supabase.co/functions/v1/payments?action=webhook` |
| WhatsApp Business | `WHATSAPP_LIVE=true`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID` | Templates aprovados: nova oportunidade, nova entrega, lembrete de turno, pagamento, cancelamento e alteração |
| Push (Expo) | `EXPO_ACCESS_TOKEN` (opcional) | Funciona sem chave; `PUSH_LIVE=false` desliga |

- [ ] Deploy das funções: `supabase functions deploy auth-otp notify maps payments`.

## 3. Apps (EAS Build)

- [ ] `npm i -g eas-cli` e `eas login`.
- [ ] Em `apps/cliente` e `apps/motoboy`: `eas init` (grava o `projectId`, necessário para o push) e preencher `.env.production` com a URL e a chave publicável do projeto de produção.
- [ ] Build de teste interno: `eas build --profile preview --platform android`.
- [ ] Build de loja: `eas build --profile production --platform all` (o perfil `production` já leva `EXPO_PUBLIC_SIMULATION=false`).
- [ ] Envio: `eas submit --profile production --platform android` e `--platform ios`.

## 4. Lojas

- [ ] Contas: Google Play Console e Apple Developer (pessoa jurídica).
- [ ] Ícones e telas: usar `logo/icone-app` e capturas dos fluxos principais (pedido, acompanhamento, ofertas, execução da entrega, ganhos).
- [ ] Política de Privacidade e Termos publicados (URL pública) — mesma versão gravada no aceite (`TERMS_VERSION`).
- [ ] Apple: justificar localização em segundo plano não é usada (só com o app aberto); texto das permissões já está no `app.json`.
- [ ] Google: formulário de Segurança dos dados (localização, telefone, fotos de documentos, dados financeiros).
- [ ] Exclusão de conta disponível no app (Perfil → Excluir conta) e por e-mail de suporte.

## 5. Painel admin e web (Cloudflare Pages)

- [ ] Conta grátis na Cloudflare; secrets `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no GitHub.
- [ ] Workflow "Publicar na Cloudflare Pages" verde e os três `*.pages.dev` abrindo.
- [ ] Domínio próprio (ex.: `app.`, `parceiro.` e `painel.motofreela.com.br`) em cada projeto do Pages.
- [x] `EXPO_PUBLIC_SIMULATION=false` e chaves públicas de produção nos `.env.production` dos apps.
- [ ] Depois de tudo no ar pela Cloudflare, desligar os projetos da Vercel.

## 6. Operação no dia 1

- [ ] Regra de preço de Mateus Leme revisada no Painel → Preços e regras.
- [ ] Parceiros aprovados com os 4 documentos (Painel → Motoboys).
- [ ] Equipe do suporte com papel "Suporte" e plantão definido.
- [ ] Teste ponta a ponta com valores reais baixos: pedido Pix → aceite → entrega com código → saque Pix.
