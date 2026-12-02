"""Resume PDFs in S3 (or any S3-compatible store). boto3 is blocking, so calls run in a worker thread."""

import asyncio
import re
from functools import lru_cache
from typing import Any

import boto3
from botocore.config import Config
from botocore.exceptions import ClientError

from app.core.config import get_settings


@lru_cache
def _client() -> Any:
    s = get_settings()
    return boto3.client(
        "s3",
        endpoint_url=s.s3_endpoint_url or None,
        region_name=s.s3_region,
        aws_access_key_id=s.s3_access_key.get_secret_value() or None,
        aws_secret_access_key=s.s3_secret_key.get_secret_value() or None,
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}, retries={"max_attempts": 3}),
    )


_bucket_ready = False


def _ensure_bucket() -> None:
    global _bucket_ready
    if _bucket_ready:
        return
    bucket = get_settings().s3_bucket
    try:
        _client().head_bucket(Bucket=bucket)
    except ClientError:
        _client().create_bucket(Bucket=bucket)
    _bucket_ready = True


def object_key(resume_id: int, label: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", label.lower()).strip("-")[:60] or "resume"
    return f"resumes/{resume_id}-{slug}.pdf"


def _put(key: str, data: bytes) -> None:
    _ensure_bucket()
    _client().put_object(Bucket=get_settings().s3_bucket, Key=key, Body=data, ContentType="application/pdf")


def _get(key: str) -> bytes:
    _ensure_bucket()
    return _client().get_object(Bucket=get_settings().s3_bucket, Key=key)["Body"].read()


def _delete(key: str) -> None:
    _client().delete_object(Bucket=get_settings().s3_bucket, Key=key)


async def put_pdf(key: str, data: bytes) -> None:
    await asyncio.to_thread(_put, key, data)


async def get_pdf(key: str) -> bytes:
    return await asyncio.to_thread(_get, key)


async def delete_pdf(key: str) -> None:
    await asyncio.to_thread(_delete, key)
