using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;

namespace Nostalgia_MVC.Models.Validation;

[AttributeUsage(AttributeTargets.Property | AttributeTargets.Parameter, AllowMultiple = false)]
public sealed partial class JordanianMobileAttribute : ValidationAttribute
{
    public JordanianMobileAttribute()
    {
        ErrorMessage = "Enter a valid Jordanian mobile number, e.g. 079 123 4567 or +962 79 123 4567.";
    }

    public override bool IsValid(object? value)
    {
        if (value is null) return true;
        if (value is not string phone) return false;
        var compact = Regex.Replace(phone.Trim(), @"[\s().-]", string.Empty);
        return MobilePattern().IsMatch(compact);
    }

    [GeneratedRegex(@"^(?:07[789]\d{7}|(?:\+962|00962|962)7[789]\d{7})$", RegexOptions.CultureInvariant)]
    private static partial Regex MobilePattern();
}
