revoke execute on function public.create_order_secure(
  uuid,
  public.payment_method,
  text,
  text,
  text,
  jsonb
) from anon;

revoke execute on function public.merchant_update_order_status(
  uuid,
  public.order_status
) from anon;

revoke execute on function public.verify_order_payment(uuid) from anon;

revoke execute on function public.driver_update_order_status(
  uuid,
  public.order_status
) from anon;
