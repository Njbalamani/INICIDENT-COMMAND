from django.urls import path
from .views import catalogs, departments, recovery, summary, trends

urlpatterns = [
    path("analytics/summary/", summary, name="analytics-summary"),
    path("analytics/trends/", trends, name="analytics-trends"),
    path("analytics/departments/", departments, name="analytics-departments"),
    path("analytics/recovery/", recovery, name="analytics-recovery"),
    path("analytics/catalogs/", catalogs, name="analytics-catalogs"),
]
