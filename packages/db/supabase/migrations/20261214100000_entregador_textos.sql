-- Parceiro → Entregador nas mensagens que o banco mostra ao usuário.
-- Reescreve só o texto das mensagens; o resto de cada função fica igual
-- (create or replace mantém dono, permissões e assinatura).
do $$
declare
  fn regprocedure;
  def text;
  fns regprocedure[] := array[
    'public.add_pix_key(public.pix_key_type, text)',
    'public.submit_courier_application()',
    'public.request_payout(numeric, uuid)',
    'public.admin_set_courier_status(uuid, public.courier_status, text)',
    'public.publish_page(text, text, text[], text)',
    'public.my_referral_code()',
    'public.food_order_transition(uuid, text, integer, text)',
    'private.food_event(public.food_orders, text, text)'
  ]::regprocedure[];
begin
  foreach fn in array fns loop
    def := pg_get_functiondef(fn);
    def := replace(def, 'Somente parceiros cadastram', 'Somente entregadores cadastram');
    def := replace(def, 'Cadastro de parceiro não encontrado', 'Cadastro de entregador não encontrado');
    def := replace(def, 'Saque disponível só para parceiros aprovados', 'Saque disponível só para entregadores aprovados');
    def := replace(def, '''Parceiro não encontrado''', '''Entregador não encontrado''');
    def := replace(def, 'Só parceiros aprovados publicam', 'Só entregadores aprovados publicam');
    def := replace(def, 'é para parceiros aprovados', 'é para entregadores aprovados');
    def := replace(def, 'feita pelo motoboy parceiro', 'feita pelo entregador MotoFreela');
    def := replace(def, 'um motoboy parceiro vai buscar.', 'um entregador MotoFreela vai buscar.');
    execute def;
  end loop;
end $$;

update public.reward_prizes
set conditions = array_replace(conditions, 'Entrega grátis por motoboy parceiro.', 'Entrega grátis por entregador MotoFreela.')
where 'Entrega grátis por motoboy parceiro.' = any (conditions);
