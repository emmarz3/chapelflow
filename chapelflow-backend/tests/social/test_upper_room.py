import pytest


@pytest.mark.django_db
class TestUpperRoom:
    def test_story_upload_is_a_private_24_hour_media_post(self, api_client, make_user, branch_a, settings, tmp_path):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from django.utils import timezone
        from apps.social.models import SocialPost

        settings.STORAGE_PROVIDER = "local"
        settings.UPPER_ROOM_STORAGE_PROVIDER = "local"
        settings.MEDIA_ROOT = tmp_path
        api_client.force_authenticate(user=make_user(email="story-publisher@chapelflow.test", branch=branch_a))
        file = SimpleUploadedFile("short.mp4", b"\x00\x00\x00\x18ftypmp42" + b"story clip", "video/mp4")
        response = api_client.post("/api/v1/social/stories/", {"files": file}, format="multipart")
        assert response.status_code == 201
        story = SocialPost.objects.get(pk=response.data["data"]["id"])
        assert story.is_story
        assert 23.9 < (story.expires_at - timezone.now()).total_seconds() / 3600 <= 24
        assert len(response.data["data"]["media"]) == 1
        assert api_client.get("/api/v1/social/posts/").data["data"]["items"] == []

    def test_story_visibility_and_expiry(self, api_client, make_user, branch_a, branch_b):
        from datetime import timedelta
        from django.utils import timezone
        from apps.social.models import SocialPost

        author = make_user(email="story-author@chapelflow.test", branch=branch_a)
        api_client.force_authenticate(user=author)
        live = SocialPost.objects.create(branch=branch_a, author=author, caption="Live story", is_story=True, expires_at=timezone.now() + timedelta(hours=1))
        expired = SocialPost.objects.create(branch=branch_a, author=author, caption="Expired story", is_story=True, expires_at=timezone.now() - timedelta(seconds=1))
        foreign = SocialPost.objects.create(branch=branch_b, author=author, caption="Other branch", is_story=True, expires_at=timezone.now() + timedelta(hours=1))
        stories = api_client.get("/api/v1/social/stories/")
        assert stories.status_code == 200
        assert [item["id"] for item in stories.data["data"]] == [str(live.id)]
        assert api_client.get("/api/v1/social/posts/").data["data"]["items"] == []
        assert api_client.get(f"/api/v1/social/posts/{expired.id}/").status_code == 400
        assert api_client.get(f"/api/v1/social/posts/{foreign.id}/").status_code == 400

    def test_branchless_super_admin_can_view_post_and_moderate_across_branches(
        self, api_client, make_user, super_admin, branch_a, branch_b,
    ):
        from apps.social.models import SocialPost, SocialPostStatus

        author = make_user(email="branch-author@chapelflow.test", branch=branch_a)
        first = SocialPost.objects.create(branch=branch_a, author=author, caption="First chapel")
        second = SocialPost.objects.create(branch=branch_b, author=author, caption="Second chapel")
        assert super_admin.branch_id is None
        api_client.force_authenticate(user=super_admin)

        feed = api_client.get("/api/v1/social/posts/")
        assert feed.status_code == 200
        assert {post["id"] for post in feed.data["data"]["items"]} == {str(first.id), str(second.id)}
        assert {branch["id"] for branch in feed.data["data"]["branches"]} == {branch_a.id, branch_b.id}
        assert {post["branch_name"] for post in feed.data["data"]["items"]} == {branch_a.name, branch_b.name}

        missing_branch = api_client.post("/api/v1/social/posts/", {"caption": "Admin update"}, format="multipart")
        assert missing_branch.status_code == 400
        invalid_branch = api_client.post("/api/v1/social/posts/", {"branch": "invalid", "caption": "Admin update"}, format="multipart")
        assert invalid_branch.status_code == 400
        posted = api_client.post("/api/v1/social/posts/", {"branch": str(branch_b.id), "caption": "Admin update"}, format="multipart")
        assert posted.status_code == 201
        assert SocialPost.objects.get(pk=posted.data["data"]["id"]).branch_id == branch_b.id
        assert api_client.post(f"/api/v1/social/posts/{first.id}/like/").status_code == 200
        assert api_client.delete(f"/api/v1/social/posts/{second.id}/").status_code == 200
        second.refresh_from_db()
        assert second.status == SocialPostStatus.REMOVED

    def test_member_cannot_override_branch_when_posting(self, api_client, make_user, branch_a, branch_b):
        from apps.social.models import SocialPost

        member = make_user(email="branch-member@chapelflow.test", branch=branch_a)
        api_client.force_authenticate(user=member)
        posted = api_client.post("/api/v1/social/posts/", {"branch": str(branch_b.id), "caption": "My update"}, format="multipart")
        assert posted.status_code == 201
        assert SocialPost.objects.get(pk=posted.data["data"]["id"]).branch_id == branch_a.id

    def test_railway_bucket_video_upload_and_playback_redirect(
        self, api_client, make_user, branch_a, settings, monkeypatch,
    ):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.uploads.storage import S3StorageService

        settings.UPPER_ROOM_STORAGE_PROVIDER = "auto"
        settings.CLOUDINARY_CLOUD_NAME = ""
        settings.CLOUDINARY_API_KEY = ""
        settings.CLOUDINARY_API_SECRET = ""
        settings.AWS_S3_ENDPOINT_URL = "https://t3.storageapi.dev"
        settings.AWS_S3_ADDRESSING_STYLE = "virtual"
        settings.AWS_STORAGE_BUCKET_NAME = "chapelflow-media-test"
        settings.AWS_S3_REGION_NAME = "auto"
        data = b"\x00\x00\x00\x18ftypmp42" + b"video bytes"

        class BucketClient:
            def upload_fileobj(self, fileobj, bucket, key, ExtraArgs):
                assert fileobj.read() == data
                assert bucket == "chapelflow-media-test"
                assert key.startswith("upper-room/")
                assert ExtraArgs["ContentType"] == "video/mp4"

            def generate_presigned_url(self, operation, Params, ExpiresIn):
                assert operation == "get_object"
                assert Params["Key"].startswith("upper-room/")
                return "https://chapelflow-media-test.t3.storageapi.dev/signed-video"

        monkeypatch.setattr(S3StorageService, "_client", lambda self: BucketClient())
        api_client.force_authenticate(user=make_user(email="bucket-video@chapelflow.test", branch=branch_a))
        posted = api_client.post("/api/v1/social/posts/", {
            "files": SimpleUploadedFile("worship.mp4", data, "video/mp4"),
        }, format="multipart")
        assert posted.status_code == 201
        path = posted.data["data"]["media"][0]["url"]
        assert path.startswith("/api/v1/social/media/")
        playback = api_client.get(path)
        assert playback.status_code == 302
        assert playback["Location"] == "https://chapelflow-media-test.t3.storageapi.dev/signed-video"

    def test_hidden_post_media_is_not_delivered(self, api_client, make_user, branch_a, settings, tmp_path):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.moderation.models import ModerationRestriction, RestrictionState, TargetKind
        from apps.social.models import SocialPostMedia

        settings.STORAGE_PROVIDER = "local"
        settings.UPPER_ROOM_STORAGE_PROVIDER = "local"
        settings.MEDIA_ROOT = tmp_path
        author = make_user(email="hidden-media-author@chapelflow.test", branch=branch_a)
        api_client.force_authenticate(user=author)
        posted = api_client.post("/api/v1/social/posts/", {
            "caption": "A post awaiting moderation",
            "files": SimpleUploadedFile("worship.mp4", b"\x00\x00\x00\x18ftypmp42video bytes", "video/mp4"),
        }, format="multipart")
        assert posted.status_code == 201

        media = SocialPostMedia.objects.get()
        ModerationRestriction.objects.create(
            branch=branch_a,
            target_kind=TargetKind.POST,
            target_id=media.post_id,
            state=RestrictionState.HIDDEN,
        )
        assert api_client.get(f"/api/v1/social/media/{media.upload_id}/").status_code == 404

    def test_local_video_streams_from_feed_with_range_and_branch_access(
        self, api_client, make_user, branch_a, branch_b, settings, tmp_path,
    ):
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.social.models import SocialPostMedia

        settings.STORAGE_PROVIDER = "local"
        settings.MEDIA_ROOT = tmp_path
        settings.PUBLIC_BACKEND_URL = "https://chapelflow-api.example"
        video = b"\x00\x00\x00\x18ftypmp42" + b"playable video bytes"
        author = make_user(email="video-author@chapelflow.test", branch=branch_a)
        api_client.force_authenticate(user=author)
        posted = api_client.post("/api/v1/social/posts/", {
            "caption": "Worship video",
            "files": SimpleUploadedFile("worship.mp4", video, "video/mp4"),
        }, format="multipart")
        assert posted.status_code == 201
        media = SocialPostMedia.objects.get()
        path = posted.data["data"]["media"][0]["url"]
        assert path == f"/api/v1/social/media/{media.upload_id}/"

        streamed = api_client.get(path, HTTP_RANGE="bytes=0-11")
        assert streamed.status_code == 206
        assert streamed["Content-Type"] == "video/mp4"
        assert streamed["Content-Range"] == f"bytes 0-11/{len(video)}"
        assert b"".join(streamed.streaming_content) == video[:12]

        api_client.force_authenticate(user=make_user(email="video-outsider@chapelflow.test", branch=branch_b))
        assert api_client.get(path).status_code == 404

        api_client.force_authenticate(user=author)
        api_client.delete(f"/api/v1/social/posts/{media.post_id}/")
        assert api_client.get(path).status_code == 404

    @pytest.mark.parametrize("provider", ["cloudinary", "auto"])
    @pytest.mark.parametrize("filename,content,content_type", [
        ("worship.png", b"\x89PNG\r\n\x1a\n" + b"image content", "image/png"),
        ("worship.mp4", b"\x00\x00\x00\x18ftypmp42" + b"video content", "video/mp4"),
    ])
    def test_media_post_passes_django_credentials_and_binary_stream_to_cloudinary(
        self, api_client, make_user, branch_a, settings, monkeypatch,
        filename, content, content_type, provider,
    ):
        import cloudinary.uploader
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.social.models import SocialPostMedia

        settings.STORAGE_PROVIDER = "local"
        settings.UPPER_ROOM_STORAGE_PROVIDER = provider
        settings.CLOUDINARY_CLOUD_NAME = "test-cloud"
        settings.CLOUDINARY_API_KEY = "test-key"
        settings.CLOUDINARY_API_SECRET = "test-secret"
        url = "https://res.cloudinary.com/test-cloud/upload/worship"

        def upload(file_obj, **options):
            assert file_obj.read() == content
            assert options["cloud_name"] == "test-cloud"
            assert options["api_key"] == "test-key"
            assert options["api_secret"] == "test-secret"
            assert options["resource_type"] == "auto"
            return {"secure_url": url}

        monkeypatch.setattr(cloudinary.uploader, "upload", upload)
        api_client.force_authenticate(user=make_user(email="media@chapelflow.test", branch=branch_a))
        response = api_client.post("/api/v1/social/posts/", {
            "caption": "Sunday worship", "files": SimpleUploadedFile(filename, content, content_type),
        }, format="multipart")

        assert response.status_code == 201
        assert SocialPostMedia.objects.get().upload.file_url == url
        assert response.data["data"]["media"][0]["url"] == url
        feed = api_client.get("/api/v1/social/posts/")
        assert feed.status_code == 200
        assert feed.data["data"]["items"][0]["caption"] == "Sunday worship"

    def test_posts_are_visible_only_to_their_chapel_branch(self, api_client, make_user, branch_a, branch_b):
        from apps.social.models import SocialPost

        author = make_user(email="author@chapelflow.test", branch=branch_a)
        other_branch_member = make_user(email="other@chapelflow.test", branch=branch_b)
        SocialPost.objects.create(branch=branch_a, author=author, caption="Sunday worship was beautiful.")

        api_client.force_authenticate(user=other_branch_member)
        response = api_client.get("/api/v1/social/posts/")

        assert response.status_code == 200
        assert response.data["data"]["items"] == []

    def test_a_like_toggles_without_duplicate_reactions(self, api_client, make_user, branch_a):
        from apps.social.models import SocialPost, SocialReaction

        user = make_user(email="member@chapelflow.test", branch=branch_a)
        post = SocialPost.objects.create(branch=branch_a, author=user, caption="A good word today.")
        api_client.force_authenticate(user=user)

        first = api_client.post(f"/api/v1/social/posts/{post.id}/like/")
        second = api_client.post(f"/api/v1/social/posts/{post.id}/like/")

        assert first.status_code == 200
        assert first.data["data"] == {"liked": True, "like_count": 1}
        assert second.status_code == 200
        assert second.data["data"] == {"liked": False, "like_count": 0}
        assert SocialReaction.objects.filter(post=post, user=user).count() == 0

    def test_comments_require_content_and_return_the_author(self, api_client, make_user, branch_a):
        from apps.social.models import SocialPost

        user = make_user(email="commenter@chapelflow.test", branch=branch_a, first_name="Ada", last_name="Grace")
        post = SocialPost.objects.create(branch=branch_a, author=user, caption="Welcome to The Upper Room.")
        api_client.force_authenticate(user=user)

        empty = api_client.post(f"/api/v1/social/posts/{post.id}/comments/", {"body": ""}, format="json")
        created = api_client.post(f"/api/v1/social/posts/{post.id}/comments/", {"body": "Amen to this."}, format="json")

        assert empty.status_code == 400
        assert created.status_code == 201
        assert created.data["data"]["author_name"] == "Ada Grace"
        assert created.data["data"]["body"] == "Amen to this."
