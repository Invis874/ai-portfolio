from rest_framework import serializers
from django.utils import timezone
from .models import Product, SalesData, Order


class ProductSerializer(serializers.ModelSerializer):
    class Meta:
        model = Product
        fields = ['id', 'name', 'price', 'category', 'is_active']


class SalesDataSerializer(serializers.ModelSerializer):
    
    class Meta:
        model = SalesData
        fields = ['id', 'order', 'product_name', 'category', 'quantity', 'revenue', 
                  'date', 'created_at']
        read_only_fields = ['id', 'created_at', 'created_by']

    def validate_date(self, value):
        if value > timezone.localdate():
            raise serializers.ValidationError("Дата продажи не может быть в будущем.")
        return value

    def validate_revenue(self, value):
        if value < 0:
            raise serializers.ValidationError("Выручка не может быть отрицательной.")
        return value

    def validate_quantity(self, value):
        if value < 0:
            raise serializers.ValidationError("Количество не может быть отрицательным.")
        return value


class OrderSerializer(serializers.ModelSerializer):
    items = SalesDataSerializer(many=True, read_only=True)
    created_by_username = serializers.SerializerMethodField()
    
    class Meta:
        model = Order
        fields = [
            'id', 'user', 'session_key', 'status', 'total_price',
            'created_at', 'items',
            'created_by_username', 'confirmed_at',
        ]

    def get_created_by_username(self, obj):
        return obj.created_by.username if obj.created_by else None


class ChartConfigSerializer(serializers.Serializer):
    """Для сохранения настроек графиков (будем хранить в сессии/кеше)"""
    chart_type = serializers.ChoiceField(choices=['bar', 'line', 'pie'], default='bar')
    color = serializers.CharField(default='#8884d8')
    show_legend = serializers.BooleanField(default=True)