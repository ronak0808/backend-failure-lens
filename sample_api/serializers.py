from rest_framework import serializers

from .models import Organisation, Vendor


class OrganisationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organisation
        fields = ['id', 'name', 'created_at']
        read_only_fields = ['id', 'created_at']


class VendorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Vendor
        fields = ['id', 'organisation', 'name', 'email', 'created_at']
        read_only_fields = ['id', 'created_at']
