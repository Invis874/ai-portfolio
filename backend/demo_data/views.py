from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticatedOrReadOnly, IsAuthenticated, AllowAny
from rest_framework_simplejwt.authentication import JWTAuthentication
from django.db.models import Sum, Count, Q
from django.utils import timezone
from datetime import datetime, timedelta, date
from .models import Product, SalesData, Order
from .serializers import SalesDataSerializer, OrderSerializer, ChartConfigSerializer, ProductSerializer
from .services import create_order_with_items, get_sales_stats


class SalesDataViewSet(viewsets.ModelViewSet):
    """API для работы с данными продаж"""
    queryset = SalesData.objects.all()
    serializer_class = SalesDataSerializer
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticatedOrReadOnly]
    
    def get_permissions(self):
        """Разные права для разных действий"""
        if self.action in ['update', 'partial_update', 'destroy', 'create']:
            # Только авторизованные могут менять данные
            self.permission_classes = [IsAuthenticated]
        return super().get_permissions()

    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def create_with_items(self, request):
        items = request.data.get('items', [])
        if not items:
            return Response({'error': 'items required'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            order = create_order_with_items(
                items,
                session_key=request.data.get('session_key'),
                user_id=request.data.get('user_id'),
                created_by=request.user,
                status='confirmed',
            )
        except ValueError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'])
    def stats(self, request):
        return Response(get_sales_stats(
            start_date=request.query_params.get('start_date'),
            end_date=request.query_params.get('end_date'),
            category=request.query_params.get('category'),
        ))
    
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def bulk_create(self, request):
        """Массовое создание записей (для демо)"""
        data = request.data
        if isinstance(data, list):
            created = []
            for item in data:
                serializer = self.get_serializer(data=item)
                if serializer.is_valid():
                    serializer.save()
                    created.append(serializer.data)
            return Response(created, status=status.HTTP_201_CREATED)
        return Response({'error': 'Expected list of items'}, status=status.HTTP_400_BAD_REQUEST)


class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.all().prefetch_related('items')
    serializer_class = OrderSerializer
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticatedOrReadOnly]

    def get_permissions(self):
        if self.action in ['confirm', 'cancel']:
            return [IsAuthenticated()]
        return super().get_permissions()

    @action(detail=True, methods=['post'])
    def confirm(self, request, pk=None):
        try:
            order = Order.objects.get(pk=pk)
        except Order.DoesNotExist:
            return Response({'error': 'Заказ не найден'}, status=status.HTTP_404_NOT_FOUND)

        profile = getattr(request.user, 'profile', None)
        if not profile or profile.role not in ['operator', 'admin']:
            return Response({'error': 'Только оператор может подтвердить'}, status=status.HTTP_403_FORBIDDEN)

        order.status = 'confirmed'
        order.created_by = request.user
        order.confirmed_at = timezone.now()
        order.save(update_fields=['status', 'created_by', 'confirmed_at'])
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        try:
            order = Order.objects.get(pk=pk)
        except Order.DoesNotExist:
            return Response({'error': 'Заказ не найден'}, status=404)

        profile = getattr(request.user, 'profile', None)
        if not profile or profile.role not in ['operator', 'admin']:
            return Response({'error': 'Только оператор может отменить'}, status=403)

        order.status = 'cancelled'
        order.save(update_fields=['status'])
        return Response(OrderSerializer(order).data)


class ProductViewSet(viewsets.ModelViewSet):
    """Меню: список для фронта (выпадающие списки) + управление для оператора."""
    queryset = Product.objects.all()
    serializer_class = ProductSerializer
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticatedOrReadOnly]