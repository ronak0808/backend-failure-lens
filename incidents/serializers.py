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


class IncidentDetailSerializer(IncidentSerializer):
    class Meta(IncidentSerializer.Meta):
        fields = [
            *IncidentSerializer.Meta.fields,
            'request_id',
            'exception_message',
            'stack_trace',
        ]
        read_only_fields = fields
