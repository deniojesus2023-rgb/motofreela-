-- MotoFreela Food: entregas criadas a partir de um pedido de restaurante.
alter type public.order_type add value if not exists 'food';
