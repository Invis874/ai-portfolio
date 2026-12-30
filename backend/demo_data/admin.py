from django.contrib import admin
from .models import SalesData, Order, Product


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ['name', 'category', 'price', 'is_active']
    list_filter = ['category', 'is_active']
    search_fields = ['name']
    list_editable = ['price', 'is_active']


@admin.register(SalesData)
class SalesDataAdmin(admin.ModelAdmin):
    list_display = ['product_name', 'category', 'quantity', 'revenue', 'date']
    list_filter = ['category', 'date']
    search_fields = ['product_name']


class SalesDataInline(admin.TabularInline):
    model = SalesData
    extra = 1
    fields = ['product_name', 'category', 'quantity', 'revenue', 'date']


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ['id', 'status', 'total_price', 'created_by', 'created_at', 'confirmed_at', 'session_key', 'user']
    list_filter = ['status']
    inlines = [SalesDataInline]
    actions = ['confirm_orders']
    
    def confirm_orders(self, request, queryset):
        queryset.update(status='confirmed')
    confirm_orders.short_description = "Подтвердить выбранные заказы"