MAX_ARTIST_SLOTS = 3
OUTPUT_BROWSER_DEFAULT = "Browser default (@artist,@artist)"
OUTPUT_MIXER_COMMA = "Mixer comma (artist, artist)"
OUTPUT_MIXER_NEWLINE = "Mixer newline"
OUTPUT_FORMATS = [
    OUTPUT_BROWSER_DEFAULT,
    OUTPUT_MIXER_COMMA,
    OUTPUT_MIXER_NEWLINE,
]


def artist_input():
    return ("STRING", {
        "multiline": False,
        "dynamicPrompts": True,
        "default": "",
    })


def weight_input():
    return ("FLOAT", {
        "default": 1.0,
        "min": 0.0,
        "max": 4.0,
        "step": 0.05,
        "tooltip": "Per-artist weight. 1.0 omits weight syntax from the output.",
    })


class AnimaArtistBrowser:
    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("artist_string",)
    OUTPUT_TOOLTIPS = ("Combined artist tags from all selected slots.",)
    FUNCTION = "build_artist_string"

    CATEGORY = "Anima"
    DESCRIPTION = "Builds a single artist tag string by combining up to three selected artist tags."
    SEARCH_ALIASES = ["artist browser", "artist tags", "anime artist", "artist string", "multi artist"]

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "artist_1": artist_input(),
                "artist_2": artist_input(),
                "artist_3": artist_input(),
                "output_format": (OUTPUT_FORMATS, {
                    "default": OUTPUT_BROWSER_DEFAULT,
                    "tooltip": (
                        "Browser default keeps the existing @artist,@artist output. "
                        "Mixer formats remove @ so the result can feed AnimaArtistPack.artist_chain."
                    ),
                }),
                "weight_1": weight_input(),
                "weight_2": weight_input(),
                "weight_3": weight_input(),
            },
        }

    @staticmethod
    def _clean_artist(value):
        display = str(value or "").strip().lstrip("@").replace("_", " ")
        display = " ".join(display.split())
        return display

    @classmethod
    def _format_artist(cls, value, output_format):
        display = cls._clean_artist(value)
        if not display:
            return ""
        if output_format == OUTPUT_BROWSER_DEFAULT:
            return f"@{display}"
        return display

    @staticmethod
    def _normalize_weight(value):
        try:
            weight = float(value)
        except (TypeError, ValueError):
            return 1.0
        return max(0.0, min(4.0, weight))

    @staticmethod
    def _format_weight(weight):
        return f"{weight:.4f}".rstrip("0").rstrip(".")

    @classmethod
    def _format_weighted_artist(cls, value, output_format, weight):
        display = cls._clean_artist(value)
        if not display:
            return ""

        normalized_weight = cls._normalize_weight(weight)
        if abs(normalized_weight - 1.0) < 1e-6:
            return cls._format_artist(display, output_format)

        weight_text = cls._format_weight(normalized_weight)
        if output_format == OUTPUT_BROWSER_DEFAULT:
            return f"@{display}:{weight_text}"
        return f"::{display}::{weight_text}"

    @staticmethod
    def _separator_for(output_format):
        if output_format == OUTPUT_MIXER_NEWLINE:
            return "\n"
        if output_format == OUTPUT_MIXER_COMMA:
            return ", "
        return ","

    def build_artist_string(
        self,
        artist_1,
        artist_2,
        artist_3,
        output_format=OUTPUT_BROWSER_DEFAULT,
        weight_1=1.0,
        weight_2=1.0,
        weight_3=1.0,
    ):
        if output_format not in OUTPUT_FORMATS:
            output_format = OUTPUT_BROWSER_DEFAULT

        artists = []
        for artist, weight in zip(
            [artist_1, artist_2, artist_3][:MAX_ARTIST_SLOTS],
            [weight_1, weight_2, weight_3][:MAX_ARTIST_SLOTS],
        ):
            artists.append(self._format_weighted_artist(artist, output_format, weight))
        combined = self._separator_for(output_format).join(artist for artist in artists if artist)
        return (combined,)


NODE_CLASS_MAPPINGS = {
    "AnimaArtistBrowser": AnimaArtistBrowser,
}

NODE_DISPLAY_NAME_MAPPINGS = {
    "AnimaArtistBrowser": "Anima Artist Browser",
}
