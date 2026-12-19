from django.db import models


class Incident(models.Model):
    occurred_at = models.DateTimeField(auto_now_add=True)
    request_id = models.UUIDField(null=True, blank=True, editable=False)
    method = models.CharField(max_length=16)
    route = models.CharField(max_length=255, blank=True)
    exception_type = models.CharField(max_length=255)
    exception_message = models.TextField(blank=True, default='')
    stack_trace = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-occurred_at', '-id']

    def __str__(self):
        return f'{self.exception_type} on {self.method} {self.route}'
