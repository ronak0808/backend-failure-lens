from rest_framework import serializers

from .models import Incident


class IncidentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Incident
        fields = [
            'id',
            'occurred_at',
            'method',
            'route',
            'exception_type',
        ]
        read_only_fields = fields
