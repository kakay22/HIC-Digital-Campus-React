"""
Regression tests for the public student-evaluation fixes.

Run with:  python manage.py test evaluation
"""

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient

from evaluation.models import EducationLevel, Student, Teacher

SUBMIT = "/api/student/evaluation/submit/"
VERIFY = "/api/student/verify-id/"


class StudentIdRulesTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.college = Student.objects.create(
            student_id="HIC-001", education_level=EducationLevel.COLLEGE,
        )
        self.basic = Student.objects.create(
            student_id="HIC-002", education_level=EducationLevel.BASIC,
        )
        self.archived = Student.objects.create(
            student_id="HIC-003",
            education_level=EducationLevel.COLLEGE,
            is_archived=True,
        )

    # ---- verify-id
    def test_verify_is_case_insensitive(self):
        r = self.client.post(VERIFY, {"student_id": "hic-001"}, format="json")
        self.assertEqual(r.status_code, 200)

    def test_verify_rejects_wrong_division(self):
        r = self.client.post(
            VERIFY,
            {"student_id": "HIC-002", "education_level": "COLLEGE"},
            format="json",
        )
        self.assertEqual(r.status_code, 404)

    def test_verify_accepts_matching_division(self):
        r = self.client.post(
            VERIFY,
            {"student_id": "HIC-002", "education_level": "BASIC"},
            format="json",
        )
        self.assertEqual(r.status_code, 200)

    def test_verify_rejects_archived_student(self):
        r = self.client.post(VERIFY, {"student_id": "HIC-003"}, format="json")
        self.assertEqual(r.status_code, 404)

    # ---- submit (these checks run before the questionnaire is read)
    def test_submit_rejects_student_from_other_division(self):
        r = self.client.post(
            SUBMIT, {"division": "COLLEGE", "student_id": "HIC-002"},
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("student_id", r.data)

    def test_submit_rejects_archived_student(self):
        r = self.client.post(
            SUBMIT, {"division": "COLLEGE", "student_id": "HIC-003"},
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("student_id", r.data)

    def test_submit_accepts_lowercase_id_past_the_student_check(self):
        # Used to fail with "Student ID is not registered." because submit
        # matched case-sensitively while verify did not.
        r = self.client.post(
            SUBMIT, {"division": "COLLEGE", "student_id": "hic-001"},
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertNotIn("student_id", r.data)   # failed later, on teacher

    def test_submit_rejects_archived_teacher(self):
        teacher = Teacher.objects.create(
            first_name="A", last_name="B",
            education_level=EducationLevel.COLLEGE, is_archived=True,
        )
        r = self.client.post(
            SUBMIT,
            {"division": "COLLEGE", "student_id": "HIC-001",
             "teacher": teacher.pk},
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertIn("teacher", r.data)
