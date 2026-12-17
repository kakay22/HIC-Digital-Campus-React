"""Fixed vocabularies and business rules for the admissions workflow."""

from evaluation.models import EducationLevel

# ---------------------------------------------------------------- statuses

DRAFT = "DRAFT"
SUBMITTED = "SUBMITTED"
UNDER_REVIEW = "UNDER_REVIEW"
DOCUMENTS_REQUIRED = "DOCUMENTS_REQUIRED"
APPROVED = "APPROVED"
WAITLISTED = "WAITLISTED"
REJECTED = "REJECTED"
ENROLLED = "ENROLLED"
WITHDRAWN = "WITHDRAWN"

# Which status may follow which. This table is the single source of truth;
# every status change goes through services.change_status().
TRANSITIONS = {
    DRAFT: {SUBMITTED, WITHDRAWN},
    SUBMITTED: {UNDER_REVIEW, DOCUMENTS_REQUIRED, REJECTED, WITHDRAWN},
    UNDER_REVIEW: {
        DOCUMENTS_REQUIRED, APPROVED, WAITLISTED, REJECTED, WITHDRAWN,
    },
    DOCUMENTS_REQUIRED: {SUBMITTED, REJECTED, WITHDRAWN},
    WAITLISTED: {APPROVED, REJECTED, WITHDRAWN},
    APPROVED: {ENROLLED, WITHDRAWN},
    REJECTED: set(),
    ENROLLED: set(),
    WITHDRAWN: set(),
}

# Statuses an administrator may choose directly. ENROLLED is only reachable
# through the enrollment-confirmation action, which also creates the Student.
ADMIN_SETTABLE = {
    UNDER_REVIEW, DOCUMENTS_REQUIRED, APPROVED, WAITLISTED, REJECTED,
}

# The applicant may edit the form and documents only in these statuses.
APPLICANT_EDITABLE = {DRAFT, DOCUMENTS_REQUIRED}

# A decision note is mandatory for these.
NOTE_REQUIRED = {REJECTED, DOCUMENTS_REQUIRED, WAITLISTED}

# ---------------------------------------------------------------- documents

BIRTH_CERT = "BIRTH_CERT"
REPORT_CARD = "REPORT_CARD"
FORM_137 = "FORM_137"
TOR = "TOR"
HONORABLE_DISMISSAL = "HONORABLE_DISMISSAL"
GOOD_MORAL = "GOOD_MORAL"
ID_PHOTO = "ID_PHOTO"
OTHER = "OTHER"

DOCUMENT_TYPES = [
    (BIRTH_CERT, "PSA birth certificate"),
    (REPORT_CARD, "Report card (Form 138)"),
    (FORM_137, "Permanent record (Form 137)"),
    (TOR, "Transcript of records"),
    (HONORABLE_DISMISSAL, "Honorable dismissal / transfer credential"),
    (GOOD_MORAL, "Certificate of good moral character"),
    (ID_PHOTO, "2x2 ID photo"),
    (OTHER, "Other supporting document"),
]

NEW = "NEW"
TRANSFEREE = "TRANSFEREE"
RETURNEE = "RETURNEE"

APPLICANT_TYPES = [
    (NEW, "New student"),
    (TRANSFEREE, "Transferee"),
    (RETURNEE, "Returning student"),
]


def required_documents(education_level, applicant_type):
    """Document types that must be verified before submitting."""
    base = [BIRTH_CERT, ID_PHOTO]

    if education_level == EducationLevel.COLLEGE:
        if applicant_type == TRANSFEREE:
            return base + [TOR, HONORABLE_DISMISSAL, GOOD_MORAL]
        return base + [REPORT_CARD, GOOD_MORAL]

    # Basic Education
    if applicant_type == TRANSFEREE:
        return base + [REPORT_CARD, FORM_137]
    return base + [REPORT_CARD]


# ---------------------------------------------------------------- levels

COLLEGE_YEAR_LEVELS = [
    "1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year",
]

BASIC_YEAR_LEVELS = [
    "Kindergarten",
    *[f"Grade {n}" for n in range(1, 13)],
]


def year_levels(education_level):
    return (
        COLLEGE_YEAR_LEVELS
        if education_level == EducationLevel.COLLEGE
        else BASIC_YEAR_LEVELS
    )
