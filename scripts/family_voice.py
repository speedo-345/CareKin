import base64
import json
import os
import sys
import tempfile
from pathlib import Path


def load_model():
    import faulthandler
    faulthandler.enable()
    import torch
    from TTS.tts.configs.xtts_config import XttsConfig
    from TTS.tts.models.xtts import Xtts

    torch.set_num_threads(min(6, os.cpu_count() or 1))
    directory = Path(os.environ["FAMILIAR_XTTS_MODEL"])
    config = XttsConfig()
    config.load_json(str(directory / "config.json"))
    from TTS.tts.layers.xtts.tokenizer import VoiceBpeTokenizer
    # Map the verified checkpoint so the OS can page weights from disk on smaller laptops.
    state = torch.load(str(directory / "model.pth"), map_location="cpu", mmap=True, weights_only=True)["model"]
    from accelerate import init_empty_weights
    with init_empty_weights(include_buffers=False):
        model = Xtts.init_from_config(config)
        model.tokenizer = VoiceBpeTokenizer(vocab_file=str(directory / "vocab.json"))
        model.init_models()
    model.load_state_dict(state, assign=True)
    for module in model.modules():
        for name, buffer in module.named_buffers(recurse=False):
            if not buffer.is_meta:
                continue
            if name == "bias" and buffer.ndim == 4:
                module.bias = torch.tril(torch.ones(buffer.shape, dtype=buffer.dtype))
            elif name == "masked_bias":
                module.masked_bias = torch.tensor(-1e4)
            else:
                raise RuntimeError(f"Missing XTTS inference buffer: {name}")
    model.hifigan_decoder.eval()
    model.gpt.init_gpt_for_inference(kv_cache=model.args.kv_cache)
    model.gpt.eval()
    return model, config.audio.output_sample_rate


def synthesize(model, sample_rate, request):
    import soundfile
    import torch
    with tempfile.TemporaryDirectory() as temp, torch.inference_mode():
        reference = Path(temp) / "reference.wav"
        reference.write_bytes(base64.b64decode(request["sample"], validate=True))
        latent, speaker = model.get_conditioning_latents(audio_path=[str(reference)])
        result = model.inference(request["text"], request["language"], latent, speaker)
        output = Path(temp) / "generated.wav"
        soundfile.write(str(output), result["wav"], sample_rate)
        return output.read_bytes()


if __name__ == "__main__":
    binary_output = os.fdopen(os.dup(1), "wb")
    os.dup2(2, 1)
    model, rate = load_model()
    if "--serve" in sys.argv:
        for line in sys.stdin:
            try:
                wav = synthesize(model, rate, json.loads(line))
                response = {"audio": base64.b64encode(wav).decode("ascii")}
            except Exception:
                import traceback
                traceback.print_exc(file=sys.stderr)
                response = {"error": "generation failed"}
            binary_output.write((json.dumps(response) + "\n").encode("ascii"))
            binary_output.flush()
    else:
        binary_output.write(synthesize(model, rate, json.load(sys.stdin)))
