import unittest

from nodes import (
    OUTPUT_MIXER_COMMA,
    OUTPUT_MIXER_NEWLINE,
    AnimaArtistBrowser,
)


class AnimaArtistBrowserTests(unittest.TestCase):
    def test_default_output_keeps_browser_format(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "@krenz", "sakimichan")

        self.assertEqual(result, ("@wlop,@krenz,@sakimichan",))

    def test_mixer_comma_strips_at_prefixes(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("@wlop", "@krenz", "", OUTPUT_MIXER_COMMA)

        self.assertEqual(result, ("wlop, krenz",))

    def test_mixer_newline_outputs_artist_chain_lines(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("@wlop", "sakimichan", "@krenz", OUTPUT_MIXER_NEWLINE)

        self.assertEqual(result, ("wlop\nsakimichan\nkrenz",))

    def test_mixer_format_preserves_injection_weight_syntax(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("::wlop::1.2", "@krenz", "", OUTPUT_MIXER_COMMA)

        self.assertEqual(result, ("::wlop::1.2, krenz",))

    def test_unknown_output_format_falls_back_to_browser_default(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "", "", "Unknown")

        self.assertEqual(result, ("@wlop",))

    def test_default_weights_are_omitted(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "krenz", "", OUTPUT_MIXER_COMMA, 1.0, 1.0, 1.0)

        self.assertEqual(result, ("wlop, krenz",))

    def test_browser_default_adds_colon_weights(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "@krenz", "sakimichan", weight_1=1.5, weight_2=0.5)

        self.assertEqual(result, ("@wlop:1.5,@krenz:0.5,@sakimichan",))

    def test_mixer_comma_adds_injection_weights(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "@krenz", "sakimichan", OUTPUT_MIXER_COMMA, 1.5, 0.5, 1.0)

        self.assertEqual(result, ("::wlop::1.5, ::krenz::0.5, sakimichan",))

    def test_mixer_newline_adds_injection_weights(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "@krenz", "sakimichan", OUTPUT_MIXER_NEWLINE, 1.5, 0.5, 1.0)

        self.assertEqual(result, ("::wlop::1.5\n::krenz::0.5\nsakimichan",))

    def test_weights_are_clamped_and_trimmed(self):
        node = AnimaArtistBrowser()

        result = node.build_artist_string("wlop", "krenz", "", OUTPUT_MIXER_COMMA, 9.0, "0.2500", 1.0)

        self.assertEqual(result, ("::wlop::4, ::krenz::0.25",))


if __name__ == "__main__":
    unittest.main()
