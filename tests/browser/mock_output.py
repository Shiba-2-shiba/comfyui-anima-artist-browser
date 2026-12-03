"""CPU-only test consumer for the browser harness; do not install in production."""


class ArtistBrowserTestOutput:
    CATEGORY = "test"
    RETURN_TYPES = ()
    FUNCTION = "record"
    OUTPUT_NODE = True

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"artist": ("STRING", {"forceInput": True})}}

    def record(self, artist):
        return {"ui": {"text": [artist]}}


NODE_CLASS_MAPPINGS = {"ArtistBrowserTestOutput": ArtistBrowserTestOutput}
