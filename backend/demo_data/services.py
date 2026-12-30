from datetime import date

from django.db import transaction
from django.db.models import Count, Q, Sum

from .models import Product, Order, SalesData


def _create_items_for_order(order, items):
    product_names = [i.get('product_name') for i in items if i.get('product_name')]
    products = {
        p.name: p
        for p in Product.objects.filter(name__in=product_names, is_active=True)
    }
    for item in items:
        product = products.get(item.get('product_name'))
        quantity = item.get('quantity', 1)
        if not product:
            continue
        SalesData.objects.create(
            order=order,
            product_name=product.name,
            category=product.category,
            quantity=quantity,
            revenue=product.price * quantity,
            date=date.today(),
        )


@transaction.atomic
def create_order_with_items(items, *, session_key=None, user_id=None,
                             created_by=None, status='pending'):
    if not items:
        raise ValueError("items is empty")

    order = Order.objects.create(
        user_id=user_id or None,
        session_key=session_key,
        status=status,
        created_by=created_by,
        confirmed_at=timezone.now() if status == 'confirmed' else None,
    )
    _create_items_for_order(order, items)
    order.recalculate_total()
    return order


@transaction.atomic
def replace_order_items(order, items, *, session_key=None):
    if not items:
        raise ValueError("items is empty")
    order.items.all().delete()
    if session_key is not None:
        order.session_key = session_key or None
        order.save(update_fields=['session_key'])
    _create_items_for_order(order, items)
    order.recalculate_total()
    return order

def get_sales_stats(*, start_date=None, end_date=None, category=None):
    """Агрегаты для дашборда. Возвращает dict."""
    queryset = SalesData.objects.filter(
        Q(order__status='confirmed') | Q(order__isnull=True)
    )
    if start_date:
        queryset = queryset.filter(date__gte=start_date)
    if end_date:
        queryset = queryset.filter(date__lte=end_date)
    if category:
        queryset = queryset.filter(category=category)

    # Считаем заказы
    total_orders = (
        queryset.filter(order__isnull=False).values('order_id').distinct().count()
        + queryset.filter(order__isnull=True).count()
    )

    return {
        'total_revenue': queryset.aggregate(total=Sum('revenue'))['total'] or 0,
        'total_quantity': queryset.aggregate(total=Sum('quantity'))['total'] or 0,
        'total_orders': total_orders,
        'by_category': list(queryset.values('category').annotate(
            revenue=Sum('revenue'),
            quantity=Sum('quantity'),
            count=Count('id'),
        )),
        'daily_stats': list(queryset.values('date').annotate(
            revenue=Sum('revenue'),
            quantity=Sum('quantity'),
        ).order_by('date')),
        'start_date': start_date,
        'end_date': end_date,
    }